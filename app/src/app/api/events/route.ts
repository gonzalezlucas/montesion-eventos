import { prisma } from "@/lib/db";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser, MANAGERS, ALL_ROLES } from "@/lib/auth";
import { eventInput, toEventData } from "@/lib/eventSchema";
import { syncInitialTables } from "@/lib/events";
import { audit } from "@/lib/audit";
import { zonedToUtc, fmtDate, fmtTime } from "@/lib/tz";

const DEFAULT_HOURS = 6; // duración supuesta si el evento no tiene hora de fin
const GAP_HOURS = 2; // margen mínimo entre eventos para no avisar
const H = 36e5;

/** Eventos que se superponen o quedan a menos de GAP_HOURS del horario indicado. */
async function nearby(date: string, startTime: string, endTime: string, exclude: string | null) {
  const start = zonedToUtc(date, startTime || "00:00");
  let end = endTime ? zonedToUtc(date, endTime) : new Date(start.getTime() + DEFAULT_HOURS * H);
  if (end <= start) end = new Date(end.getTime() + 24 * H);
  const candidates = await prisma.event.findMany({
    where: {
      status: { not: "CANCELLED" },
      startsAt: { gte: new Date(start.getTime() - 36 * H), lt: new Date(end.getTime() + GAP_HOURS * H) },
      ...(exclude ? { id: { not: exclude } } : {}),
    },
    select: { id: true, title: true, startsAt: true, endsAt: true },
    orderBy: { startsAt: "asc" },
  });
  const out = [];
  for (const c of candidates) {
    const cEnd = c.endsAt ?? new Date(c.startsAt.getTime() + DEFAULT_HOURS * H);
    const overlap = c.startsAt < end && cEnd > start;
    const gap = overlap ? 0 : Math.max(c.startsAt.getTime() - end.getTime(), start.getTime() - cEnd.getTime());
    if (overlap || gap < GAP_HOURS * H)
      out.push({
        id: c.id, title: c.title, overlap, gapMinutes: Math.round(gap / 6e4),
        when: `${fmtDate(c.startsAt)} de ${fmtTime(c.startsAt)} a ${c.endsAt ? fmtTime(c.endsAt) : "—"} h`,
      });
  }
  return out;
}

export const GET = route(async (req) => {
  await requireApiUser(ALL_ROLES);
  const url = new URL(req.url);
  const start = url.searchParams.get("start");
  const end = url.searchParams.get("end");
  const date = url.searchParams.get("date");
  const exclude = url.searchParams.get("exclude");
  if (url.searchParams.get("near") && date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const t = (k: string) => (/^\d{2}:\d{2}$/.test(url.searchParams.get(k) ?? "") ? url.searchParams.get(k)! : "");
    return ok(await nearby(date, t("startTime"), t("endTime"), exclude));
  }
  const where: Record<string, unknown> = {};
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    where.startsAt = { gte: zonedToUtc(date, "00:00"), lt: new Date(zonedToUtc(date, "00:00").getTime() + 864e5) };
    where.status = { not: "CANCELLED" };
  } else if (start && end) {
    where.startsAt = { gte: new Date(start), lt: new Date(end) };
  }
  if (exclude) where.id = { not: exclude };
  const events = await prisma.event.findMany({
    where,
    orderBy: { startsAt: "asc" },
    take: 500,
    select: {
      id: true, title: true, type: true, startsAt: true, endsAt: true, status: true, listStatus: true,
      estimatedGuests: true, contactName: true, hasSpecialDiets: true, _count: { select: { guests: true } },
    },
  });
  // Resumen de alimentación especial por evento (para el calendario)
  const dietRows = events.length
    ? await prisma.guest.findMany({
        where: { eventId: { in: events.map((e) => e.id) }, NOT: { dietTypes: { isEmpty: true } } },
        select: { eventId: true, dietTypes: true },
      })
    : [];
  const diets = new Map<string, { total: number; byType: Record<string, number> }>();
  for (const g of dietRows) {
    const d = diets.get(g.eventId) ?? { total: 0, byType: {} };
    d.total++;
    for (const t of g.dietTypes) d.byType[t] = (d.byType[t] ?? 0) + 1;
    diets.set(g.eventId, d);
  }
  return ok(events.map((e) => ({ ...e, diets: diets.get(e.id) ?? { total: 0, byType: {} } })));
});

export const POST = route(async (req) => {
  const me = await requireApiUser(MANAGERS);
  const input = eventInput.parse(await readJson(req));
  const { data, people } = toEventData(input);
  const sameDay = await prisma.event.count({
    where: {
      status: { not: "CANCELLED" },
      startsAt: { gte: zonedToUtc(input.date, "00:00"), lt: new Date(zonedToUtc(input.date, "00:00").getTime() + 864e5) },
    },
  });
  const event = await prisma.event.create({
    data: { ...data, createdById: me.id, people: { create: people } },
  });
  if (input.hasTables) await syncInitialTables(event.id, input.tableCount ?? null, input.tableNames);
  await audit({
    user: me,
    eventId: event.id,
    action: `Creó el evento «${event.title}» para el ${fmtDate(event.startsAt)}`,
    entity: "event",
    entityId: event.id,
  });
  return ok({ id: event.id, sameDay });
});
