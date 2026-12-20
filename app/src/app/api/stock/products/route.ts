import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { createOperation, listProducts } from "@/lib/stockServer";
import { productSchema } from "../productSchema";

const schema = productSchema.extend({
  initialSalon: z.number().min(0).max(1_000_000).optional(),
  initialRancho: z.number().min(0).max(1_000_000).optional(),
});

export const POST = route(async (req) => {
  const me = await requireApiUser(MANAGERS);
  const b = schema.parse(await readJson(req));
  const dup = await prisma.product.findFirst({ where: { name: { equals: b.name, mode: "insensitive" } } });
  if (dup) return fail(409, `Ya existe un producto llamado «${dup.name}».`);
  const p = await prisma.product.create({
    data: { name: b.name, category: b.category || null, unit: b.unit, unitCost: b.unitCost, salonTarget: b.salonTarget, ranchoMin: b.ranchoMin },
  });
  const lines = [
    ...(b.initialSalon ? [{ productId: p.id, warehouse: "SALON" as const, counted: b.initialSalon }] : []),
    ...(b.initialRancho ? [{ productId: p.id, warehouse: "RANCHO" as const, counted: b.initialRancho }] : []),
  ];
  // El stock inicial de ambos depósitos queda como un solo ajuste con dos movimientos.
  if (lines.length) await createOperation(me, { type: "ADJUST", notes: "Stock inicial", lines }).catch(async (e) => {
    await prisma.product.delete({ where: { id: p.id } });
    throw e;
  });
  await audit({ user: me, entity: "product", entityId: p.id, action: `Agregó el producto «${p.name}» al stock de bebidas` });
  return ok({ products: await listProducts(me, true) });
});
