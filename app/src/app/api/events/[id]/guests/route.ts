import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS, ALL_ROLES, canAddLate } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { createGuest, guestDTO, guestInput } from "@/lib/people";
import { audit } from "@/lib/audit";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(ALL_ROLES);
  const { id } = await params;
  await getEventOr404(id);
  const guests = await prisma.guest.findMany({
    where: { eventId: id },
    include: { table: true, checkedInBy: { select: { name: true } } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  return ok(guests.map((g) => ({ ...guestDTO(g), checkedInBy: g.checkedInBy?.name ?? null })));
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(ALL_ROLES);
  const { id } = await params;
  const e = await getEventOr404(id);
  const body = await readJson(req);
  const late = Boolean(body?.late);
  if (me.role === "RECEPTION" && !late) return fail(403, "No tenés permisos para esta acción.");
  if (late && !canAddLate(me)) return fail(403, "No tenés permiso para cargar invitados de último momento.");
  const g = await createGuest(e.id, e.hasTables, guestInput.parse(body), late ? "LATE" : "MANUAL");
  await audit({
    user: me, eventId: id, entity: "guest", entityId: g.id,
    action: `${late ? "Cargó invitado de último momento" : "Agregó invitado"}: ${g.lastName}, ${g.firstName}`,
  });
  return ok(guestDTO(g));
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  // Eliminación múltiple: { ids: [] }
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  await getEventOr404(id);
  const body = await readJson(req);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.slice(0, 2000) : [];
  const r = await prisma.guest.deleteMany({ where: { eventId: id, id: { in: ids } } });
  await audit({ user: me, eventId: id, entity: "guest", action: `Eliminó ${r.count} invitado(s)` });
  return ok({ deleted: r.count });
});
