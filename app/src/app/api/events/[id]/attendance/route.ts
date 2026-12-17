import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, ALL_ROLES } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { audit } from "@/lib/audit";
import { dietText } from "@/lib/labels";

type Row = {
  id: string; kind: "guest" | "vendor"; firstName: string; lastName: string; key: string;
  table: string | null; tableNumber: number | null; role: string | null;
  checkedInAt: Date | null; checkedInBy: string | null; diet: string | null;
};

async function rows(eventId: string, since?: Date) {
  const upd = since ? { updatedAt: { gt: since } } : {};
  const [guests, vendors] = await Promise.all([
    prisma.guest.findMany({
      where: { eventId, ...upd },
      include: { table: true, checkedInBy: { select: { name: true } } },
    }),
    prisma.vendor.findMany({ where: { eventId, ...upd }, include: { checkedInBy: { select: { name: true } } } }),
  ]);
  const out: Row[] = [
    ...guests.map((g) => ({
      id: g.id, kind: "guest" as const, firstName: g.firstName, lastName: g.lastName, key: g.searchKey,
      table: g.table ? g.table.name || `Mesa ${g.table.number}` : null, tableNumber: g.table?.number ?? null, role: null,
      checkedInAt: g.checkedInAt, checkedInBy: g.checkedInBy?.name ?? null,
      diet: g.dietTypes.length ? dietText(g.dietTypes, g.dietNotes) : null,
    })),
    ...vendors.map((v) => ({
      id: v.id, kind: "vendor" as const, firstName: v.firstName, lastName: v.lastName, key: v.searchKey,
      table: null, tableNumber: null, role: v.role, checkedInAt: v.checkedInAt, checkedInBy: v.checkedInBy?.name ?? null, diet: null,
    })),
  ];
  return out;
}

export const GET = route<{ id: string }>(async (req, { params }) => {
  await requireApiUser(ALL_ROLES);
  const { id } = await params;
  const e = await getEventOr404(id);
  const sinceParam = new URL(req.url).searchParams.get("since");
  const serverTime = new Date();
  const since = sinceParam ? new Date(sinceParam) : undefined;
  const [list, guestCount, vendorCount] = await Promise.all([
    rows(id, since && !isNaN(since.getTime()) ? new Date(since.getTime() - 2000) : undefined),
    prisma.guest.count({ where: { eventId: id } }),
    prisma.vendor.count({ where: { eventId: id } }),
  ]);
  return ok({
    serverTime,
    full: !since,
    hasTables: e.hasTables,
    counts: { guests: guestCount, vendors: vendorCount },
    rows: list,
  });
});

const schema = z.object({
  kind: z.enum(["guest", "vendor"]),
  personId: z.string().uuid(),
  action: z.enum(["in", "undo"]),
  device: z.string().max(60).optional(),
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(ALL_ROLES);
  const { id } = await params;
  const e = await getEventOr404(id);
  if (e.status === "CANCELLED") return fail(400, "El evento está cancelado.");
  const { kind, personId, action, device } = schema.parse(await readJson(req));
  const now = new Date();
  const model = kind === "guest" ? prisma.guest : prisma.vendor;
  // Actualización condicional: evita doble registro entre tablets.
  const where =
    action === "in"
      ? { id: personId, eventId: id, checkedInAt: null }
      : { id: personId, eventId: id, checkedInAt: { not: null } };
  const data = action === "in" ? { checkedInAt: now, checkedInById: me.id } : { checkedInAt: null, checkedInById: null };
  // @ts-expect-error — mismo shape en ambos modelos
  const r = await model.updateMany({ where, data });
  // @ts-expect-error — mismo shape en ambos modelos
  const person = await model.findFirst({ where: { id: personId, eventId: id }, include: { checkedInBy: { select: { name: true } } } });
  if (!person) return fail(404, "Persona no encontrada.");
  const name = `${person.lastName}, ${person.firstName}`;
  if (r.count === 0) {
    return ok({
      changed: false,
      checkedInAt: person.checkedInAt,
      checkedInBy: person.checkedInBy?.name ?? null,
      message: action === "in" ? `${name} ya tenía el ingreso registrado.` : `${name} no tenía ingreso registrado.`,
    });
  }
  await prisma.attendanceLog.create({
    data: {
      eventId: id, guestId: kind === "guest" ? personId : null, vendorId: kind === "vendor" ? personId : null,
      personName: name, action: action === "in" ? "CHECK_IN" : "UNDO", userId: me.id, device: device || null,
    },
  });
  if (action === "undo") {
    await audit({ user: me, eventId: id, entity: kind, entityId: personId, action: `Revirtió el ingreso de ${name}` });
  }
  return ok({ changed: true, checkedInAt: person.checkedInAt, checkedInBy: person.checkedInBy?.name ?? null });
});
