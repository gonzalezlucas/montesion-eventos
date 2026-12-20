import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { listProducts } from "@/lib/stockServer";
import { productSchema } from "../../productSchema";

async function find(pid: string) {
  if (!/^[0-9a-f-]{36}$/i.test(pid)) return null;
  return prisma.product.findUnique({ where: { id: pid } });
}

export const PATCH = route<{ pid: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { pid } = await params;
  const cur = await find(pid);
  if (!cur) return fail(404, "El producto ya no existe.");
  const b = productSchema.partial().parse(await readJson(req));
  if (b.name && b.name.toLowerCase() !== cur.name.toLowerCase()) {
    const dup = await prisma.product.findFirst({ where: { id: { not: pid }, name: { equals: b.name, mode: "insensitive" } } });
    if (dup) return fail(409, `Ya existe un producto llamado «${dup.name}».`);
  }
  const p = await prisma.product.update({
    where: { id: pid },
    data: { name: b.name, category: b.category === undefined ? undefined : b.category || null, unit: b.unit, unitCost: b.unitCost, salonTarget: b.salonTarget, ranchoMin: b.ranchoMin, active: b.active },
  });
  const what = b.active !== undefined && Object.keys(b).length === 1 ? (b.active ? "Reactivó" : "Desactivó") : "Editó";
  await audit({ user: me, entity: "product", entityId: pid, action: `${what} el producto «${p.name}» del stock de bebidas` });
  return ok({ products: await listProducts(me, true) });
});

export const DELETE = route<{ pid: string }>(async (_req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { pid } = await params;
  const cur = await find(pid);
  if (!cur) return fail(404, "El producto ya no existe.");
  const used = await prisma.stockMovement.count({ where: { productId: pid } });
  if (used) return fail(409, "Este producto ya tiene movimientos. Desactivalo en lugar de borrarlo, así se conserva el historial.");
  await prisma.product.delete({ where: { id: pid } });
  await audit({ user: me, entity: "product", entityId: pid, action: `Borró el producto «${cur.name}» del stock de bebidas` });
  return ok({ products: await listProducts(me, true) });
});
