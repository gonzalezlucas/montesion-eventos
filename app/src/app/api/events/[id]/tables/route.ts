import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS, ALL_ROLES } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { audit } from "@/lib/audit";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(ALL_ROLES);
  const { id } = await params;
  const e = await getEventOr404(id);
  const tables = await prisma.eventTable.findMany({
    where: { eventId: id },
    orderBy: { number: "asc" },
    include: {
      guests: {
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: { id: true, firstName: true, lastName: true, checkedInAt: true, dietTypes: true, dietNotes: true },
      },
    },
  });
  const unassigned = await prisma.guest.findMany({
    where: { eventId: id, tableId: null },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: { id: true, firstName: true, lastName: true, checkedInAt: true, dietTypes: true, dietNotes: true },
  });
  return ok({
    defaultCapacity: e.tableCapacity,
    // Solo las mesas configuradas; una mesa de número mayor se muestra únicamente si tiene invitados.
    tables: tables
      .filter((t) => !e.tableCount || t.number <= e.tableCount || t.guests.length > 0)
      .map((t) => ({ ...t, effectiveCapacity: t.capacity ?? e.tableCapacity })),
    unassigned,
  });
});

const schema = z.object({
  number: z.coerce.number().int().min(1).max(999),
  name: z.string().trim().max(60).optional().nullable(),
  capacity: z.coerce.number().int().min(1).max(100).optional().nullable(),
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  const e = await getEventOr404(id);
  if (!e.hasTables) return fail(400, "Este evento es de modalidad libre (sin mesas).");
  const t = schema.parse(await readJson(req));
  if (await prisma.eventTable.findUnique({ where: { eventId_number: { eventId: id, number: t.number } } }))
    return fail(409, `Ya existe la mesa ${t.number}.`);
  const created = await prisma.eventTable.create({ data: { eventId: id, number: t.number, name: t.name || null, capacity: t.capacity ?? null } });
  if (e.tableCount && t.number > e.tableCount) await prisma.event.update({ where: { id }, data: { tableCount: t.number } });
  await audit({ user: me, eventId: id, entity: "table", entityId: created.id, action: `Creó la mesa ${t.number}` });
  return ok(created);
});
