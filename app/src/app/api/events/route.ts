import { prisma } from "@/lib/db";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser, MANAGERS, ALL_ROLES } from "@/lib/auth";
import { eventInput, toEventData } from "@/lib/eventSchema";
import { syncInitialTables } from "@/lib/events";
import { audit } from "@/lib/audit";
import { zonedToUtc, fmtDate } from "@/lib/tz";

export const GET = route(async (req) => {
  await requireApiUser(ALL_ROLES);
  const url = new URL(req.url);
  const start = url.searchParams.get("start");
  const end = url.searchParams.get("end");
  const date = url.searchParams.get("date");
  const exclude = url.searchParams.get("exclude");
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
      estimatedGuests: true, _count: { select: { guests: true } },
    },
  });
  return ok(events);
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
