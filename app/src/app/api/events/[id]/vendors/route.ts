import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS, ALL_ROLES, canAddLate } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { createVendor, vendorInput } from "@/lib/people";
import { audit } from "@/lib/audit";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(ALL_ROLES);
  const { id } = await params;
  await getEventOr404(id);
  const vendors = await prisma.vendor.findMany({
    where: { eventId: id },
    include: { checkedInBy: { select: { name: true } } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  return ok(vendors.map(({ checkedInBy, ...v }) => ({ ...v, checkedInBy: checkedInBy?.name ?? null })));
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(ALL_ROLES);
  const { id } = await params;
  await getEventOr404(id);
  const body = await readJson(req);
  const late = Boolean(body?.late);
  if (me.role === "RECEPTION" && !(late && canAddLate(me))) return fail(403, "No tenés permisos para esta acción.");
  const v = await createVendor(id, vendorInput.parse(body), late ? "LATE" : "MANUAL");
  await audit({ user: me, eventId: id, entity: "vendor", entityId: v.id, action: `Agregó proveedor: ${v.lastName}, ${v.firstName} (${v.role})` });
  return ok(v);
});
