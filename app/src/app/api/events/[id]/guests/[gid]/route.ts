import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { guestDTO, guestInput, updateGuest } from "@/lib/people";
import { audit } from "@/lib/audit";

export const PATCH = route<{ id: string; gid: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, gid } = await params;
  const e = await getEventOr404(id);
  const input = guestInput.partial().parse(await readJson(req));
  const { before, after } = await updateGuest(id, e.hasTables, gid, input);
  if (input.dietTypes?.length && e.hasSpecialDiets !== true) await prisma.event.update({ where: { id }, data: { hasSpecialDiets: true } });
  await audit({
    user: me, eventId: id, entity: "guest", entityId: gid,
    action: input.dietTypes !== undefined && input.firstName === undefined
      ? `Actualizó alimentación especial: ${after.lastName}, ${after.firstName}`
      : `Editó invitado: ${after.lastName}, ${after.firstName}`,
    details: { antes: `${before.lastName}, ${before.firstName}`, mesa: after.table?.number ?? null },
  });
  return ok(guestDTO(after));
});

export const DELETE = route<{ id: string; gid: string }>(async (_req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, gid } = await params;
  await getEventOr404(id);
  const g = await prisma.guest.findFirst({ where: { id: gid, eventId: id } });
  if (!g) return fail(404, "Invitado no encontrado.");
  await prisma.guest.delete({ where: { id: gid } });
  await audit({ user: me, eventId: id, entity: "guest", entityId: gid, action: `Eliminó invitado: ${g.lastName}, ${g.firstName}` });
  return ok();
});
