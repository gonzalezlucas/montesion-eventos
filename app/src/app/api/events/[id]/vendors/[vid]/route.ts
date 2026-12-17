import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { vendorInput } from "@/lib/people";
import { searchKey, titleCase } from "@/lib/text";
import { audit } from "@/lib/audit";

export const PATCH = route<{ id: string; vid: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, vid } = await params;
  await getEventOr404(id);
  const v = vendorInput.parse(await readJson(req));
  const existing = await prisma.vendor.findFirst({ where: { id: vid, eventId: id } });
  if (!existing) return fail(404, "Proveedor no encontrado.");
  const firstName = titleCase(v.firstName), lastName = titleCase(v.lastName);
  const u = await prisma.vendor.update({
    where: { id: vid },
    data: { firstName, lastName, searchKey: searchKey(lastName, firstName), role: v.role, phone: v.phone || null, notes: v.notes || null },
  });
  await audit({ user: me, eventId: id, entity: "vendor", entityId: vid, action: `Editó proveedor: ${u.lastName}, ${u.firstName}` });
  return ok(u);
});

export const DELETE = route<{ id: string; vid: string }>(async (_req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, vid } = await params;
  const v = await prisma.vendor.findFirst({ where: { id: vid, eventId: id } });
  if (!v) return fail(404, "Proveedor no encontrado.");
  await prisma.vendor.delete({ where: { id: vid } });
  await audit({ user: me, eventId: id, entity: "vendor", entityId: vid, action: `Eliminó proveedor: ${v.lastName}, ${v.firstName}` });
  return ok();
});
