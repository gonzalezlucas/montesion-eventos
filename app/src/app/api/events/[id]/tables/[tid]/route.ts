import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { audit } from "@/lib/audit";

const schema = z.object({
  number: z.coerce.number().int().min(1).max(999).optional(),
  name: z.string().trim().max(60).optional().nullable(),
  capacity: z.union([z.coerce.number().int().min(1).max(100), z.null()]).optional(),
});

export const PATCH = route<{ id: string; tid: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, tid } = await params;
  const t = await prisma.eventTable.findFirst({ where: { id: tid, eventId: id } });
  if (!t) return fail(404, "Mesa no encontrada.");
  const body = schema.parse(await readJson(req));
  if (body.number && body.number !== t.number) {
    const clash = await prisma.eventTable.findUnique({ where: { eventId_number: { eventId: id, number: body.number } } });
    if (clash) return fail(409, `Ya existe la mesa ${body.number}.`);
  }
  const u = await prisma.eventTable.update({
    where: { id: tid },
    data: {
      number: body.number ?? t.number,
      name: body.name !== undefined ? body.name || null : t.name,
      capacity: body.capacity !== undefined ? body.capacity : t.capacity,
    },
  });
  // Marca invitados como actualizados para que las tablets vean el cambio de mesa
  await prisma.guest.updateMany({ where: { tableId: tid }, data: { updatedAt: new Date() } });
  await audit({ user: me, eventId: id, entity: "table", entityId: tid, action: `Modificó la mesa ${t.number}`, details: body });
  return ok(u);
});

export const DELETE = route<{ id: string; tid: string }>(async (_req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, tid } = await params;
  const t = await prisma.eventTable.findFirst({ where: { id: tid, eventId: id }, include: { _count: { select: { guests: true } } } });
  if (!t) return fail(404, "Mesa no encontrada.");
  await prisma.guest.updateMany({ where: { tableId: tid }, data: { tableId: null } });
  await prisma.eventTable.delete({ where: { id: tid } });
  await audit({ user: me, eventId: id, entity: "table", entityId: tid, action: `Eliminó la mesa ${t.number} (${t._count.guests} invitados quedaron sin mesa)` });
  return ok();
});
