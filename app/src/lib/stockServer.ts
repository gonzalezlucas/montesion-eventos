import "server-only";
import { prisma } from "./db";
import { HttpError, isManager, type SessionUser } from "./auth";
import { notifyManagers } from "./notifications";
import { eventEnd } from "./events";
import { fmt } from "./tz";
import type { Prisma, Product, Warehouse, StockReason, StockOpType } from "@/generated/prisma/client";
import { normText } from "./invoice";
import { describeOp, round2, fQty, type ProductVM, type OperationVM, type ConsumptionLine, type EventStockState } from "./stock";

type Tx = Prisma.TransactionClient;
const n = (d: Prisma.Decimal | number | null | undefined) => (d == null ? 0 : Number(d));
export const seesCosts = (u: SessionUser) => isManager(u);

export function productVM(p: Product, costs: boolean): ProductVM {
  return {
    id: p.id, name: p.name, category: p.category, unit: p.unit,
    unitCost: costs ? n(p.unitCost) : null,
    salonTarget: n(p.salonTarget), ranchoMin: n(p.ranchoMin),
    stockSalon: n(p.stockSalon), stockRancho: n(p.stockRancho), active: p.active,
  };
}

export async function listProducts(u: SessionUser, includeInactive = false) {
  const rows = await prisma.product.findMany({
    where: includeInactive ? {} : { active: true },
    orderBy: [{ active: "desc" }, { category: "asc" }, { name: "asc" }],
  });
  return rows.map((p) => productVM(p, seesCosts(u)));
}

const opInclude = {
  event: { select: { id: true, title: true, startsAt: true } },
  movements: { include: { product: { select: { name: true, unit: true } } } },
} satisfies Prisma.StockOperationInclude;
type OpRow = Prisma.StockOperationGetPayload<{ include: typeof opInclude }>;

export function operationVM(o: OpRow, costs: boolean, afterClose = false): OperationVM {
  return {
    ...describeOp(o.type, Boolean(o.eventId), afterClose),
    id: o.id, type: o.type, actor: o.actor, notes: o.notes,
    event: o.event ? { id: o.event.id, title: o.event.title, startsAt: o.event.startsAt.toISOString() } : null,
    createdAt: o.createdAt.toISOString(), voidedAt: o.voidedAt?.toISOString() ?? null, voidedBy: o.voidedBy,
    movements: o.movements
      .map((m) => ({
        productId: m.productId, productName: m.product.name, unit: m.product.unit,
        warehouse: m.warehouse, reason: m.reason, delta: n(m.delta),
        counted: m.counted == null ? null : n(m.counted), unitCost: costs ? n(m.unitCost) : null,
      }))
      .sort((a, b) => a.productName.localeCompare(b.productName, "es")),
  };
}

export async function listOperations(u: SessionUser, where: Prisma.StockOperationWhereInput, take = 100) {
  const rows = await prisma.stockOperation.findMany({ where, include: opInclude, orderBy: { createdAt: "desc" }, take });
  // Un pase hecho después del conteo final del mismo evento es una reposición.
  const eventIds = [...new Set(rows.filter((o) => o.type === "PREP" && o.eventId).map((o) => o.eventId!))];
  const closes = eventIds.length
    ? await prisma.stockOperation.findMany({ where: { eventId: { in: eventIds }, type: "CLOSE", voidedAt: null }, select: { eventId: true, createdAt: true } })
    : [];
  const closedAt = new Map(closes.map((c) => [c.eventId!, c.createdAt]));
  return rows.map((o) => {
    const c = o.eventId ? closedAt.get(o.eventId) : undefined;
    return operationVM(o, seesCosts(u), o.type === "PREP" && c != null && o.createdAt > c);
  });
}

/** Arma el detalle de consumo de un cierre a partir de sus movimientos. */
export function consumptionLines(op: OperationVM): ConsumptionLine[] {
  const by = new Map<string, ConsumptionLine>();
  for (const m of op.movements) {
    const l = by.get(m.productId) ?? { productId: m.productId, name: m.productName, unit: m.unit, expected: 0, counted: 0, consumed: 0, restocked: 0, cost: m.unitCost == null ? null : 0 };
    if (m.reason === "CONSUMPTION") {
      l.consumed = round2(-m.delta);
      l.counted = m.counted ?? 0;
      l.expected = round2(l.counted + l.consumed);
      l.cost = m.unitCost == null ? null : round2(l.consumed * m.unitCost);
    } else if (m.reason === "TRANSFER" && m.warehouse === "SALON") {
      l.restocked = round2(l.restocked + m.delta);
    }
    by.set(m.productId, l);
  }
  return [...by.values()];
}

export async function eventStockState(eventId: string, u: SessionUser): Promise<EventStockState> {
  const e = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, title: true, startsAt: true, endsAt: true, status: true } });
  if (!e) throw new HttpError(404, "Evento no encontrado.");
  const [products, ops] = await Promise.all([
    listProducts(u),
    listOperations(u, { eventId, type: { in: ["PREP", "CLOSE", "ADJUST"] } }),
  ]);
  const closeOp = ops.find((o) => o.type === "CLOSE" && !o.voidedAt) ?? null;
  const lines = closeOp ? consumptionLines(closeOp) : [];
  const costs = seesCosts(u);
  return {
    event: { id: e.id, title: e.title, startsAt: e.startsAt.toISOString(), endsAt: eventEnd(e).toISOString(), status: e.status },
    canSeeCosts: costs,
    canVoid: isManager(u),
    products,
    preps: ops.filter((o) => o.type === "PREP" || o.type === "ADJUST"),
    close: closeOp ? { ...closeOp, lines, total: costs ? round2(lines.reduce((a, l) => a + (l.cost ?? 0), 0)) : null } : null,
  };
}

// ---------------------------------------------------------------------------
// Operaciones: todo dentro de una transacción con los productos bloqueados,
// para que dos tablets a la vez no dejen el stock inconsistente.

type Move = { productId: string; warehouse: Warehouse; reason: StockReason; delta: number; counted?: number | null };

async function lockProducts(tx: Tx, ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) throw new HttpError(400, "Cargá al menos un producto.");
  await tx.$queryRaw`SELECT id FROM products WHERE id = ANY(${unique}::uuid[]) FOR UPDATE`;
  const rows = await tx.product.findMany({ where: { id: { in: unique } } });
  if (rows.length !== unique.length) throw new HttpError(400, "Uno de los productos ya no existe. Actualizá la pantalla.");
  return new Map(rows.map((p) => [p.id, p]));
}

async function applyMoves(tx: Tx, opId: string, moves: Move[], products: Map<string, Product>) {
  const live = new Map([...products].map(([id, p]) => [id, { salon: n(p.stockSalon), rancho: n(p.stockRancho) }]));
  const data: Prisma.StockMovementCreateManyInput[] = [];
  for (const m of moves) {
    const delta = round2(m.delta);
    if (delta === 0 && m.counted == null) continue;
    const s = live.get(m.productId)!;
    if (m.warehouse === "SALON") s.salon = round2(s.salon + delta);
    else s.rancho = round2(s.rancho + delta);
    data.push({ operationId: opId, productId: m.productId, warehouse: m.warehouse, reason: m.reason, delta, counted: m.counted ?? null, unitCost: products.get(m.productId)!.unitCost });
  }
  if (!data.length) throw new HttpError(400, "No hay cantidades para registrar.");
  await tx.stockMovement.createMany({ data });
  for (const [id, s] of live) {
    const p = products.get(id)!;
    if (s.salon !== n(p.stockSalon) || s.rancho !== n(p.stockRancho)) {
      await tx.product.update({ where: { id }, data: { stockSalon: s.salon, stockRancho: s.rancho } });
    }
  }
}

function assertRancho(p: Product, qty: number) {
  if (qty > n(p.stockRancho) + 1e-9)
    throw new HttpError(400, `En el Rancho hay ${fQty(n(p.stockRancho))} ${p.unit} de ${p.name}; no alcanza para pasar ${fQty(qty)}.`);
}

export type OpInput =
  | { type: "PURCHASE"; notes?: string | null; lines: { productId: string; quantity: number; unitCost?: number | null }[] }
  | { type: "PREP" | "TRANSFER"; eventId?: string | null; notes?: string | null; lines: { productId: string; quantity: number }[] }
  | { type: "CLOSE"; eventId: string; notes?: string | null; lines: { productId: string; counted: number; restock: number }[] }
  | { type: "ADJUST"; eventId?: string | null; notes?: string | null; lines: { productId: string; warehouse: Warehouse; counted: number }[] };

export async function createOperation(u: SessionUser, input: OpInput) {
  const opId = await prisma.$transaction(async (tx) => {
    const ids = input.lines.map((l) => l.productId);
    const keys = input.lines.map((l) => `${l.productId}:${"warehouse" in l ? l.warehouse : ""}`);
    if (new Set(keys).size !== keys.length) throw new HttpError(400, "Hay un producto repetido.");
    const products = await lockProducts(tx, ids);
    const eventId = "eventId" in input ? input.eventId ?? null : null;
    if (input.type === "CLOSE") {
      const prev = await tx.stockOperation.findFirst({ where: { eventId, type: "CLOSE", voidedAt: null } });
      if (prev) throw new HttpError(409, "Este evento ya tiene el cierre de bebidas cargado. Para rehacerlo, primero anulá el cierre anterior.");
    }
    const op = await tx.stockOperation.create({
      data: { type: input.type as StockOpType, eventId, userId: u.id, actor: u.name, notes: input.notes?.trim() || null },
    });
    const moves: Move[] = [];
    switch (input.type) {
      case "PURCHASE":
        for (const l of input.lines) {
          if (l.unitCost != null && l.unitCost !== n(products.get(l.productId)!.unitCost)) {
            const p = await tx.product.update({ where: { id: l.productId }, data: { unitCost: l.unitCost } });
            products.set(p.id, p);
          }
          moves.push({ productId: l.productId, warehouse: "RANCHO", reason: "PURCHASE", delta: l.quantity });
        }
        break;
      case "PREP":
      case "TRANSFER":
        for (const l of input.lines) {
          assertRancho(products.get(l.productId)!, l.quantity);
          moves.push({ productId: l.productId, warehouse: "RANCHO", reason: "TRANSFER", delta: -l.quantity });
          moves.push({ productId: l.productId, warehouse: "SALON", reason: "TRANSFER", delta: l.quantity });
        }
        break;
      case "CLOSE":
        for (const l of input.lines) {
          const p = products.get(l.productId)!;
          // Consumo = lo que debería haber en el salón − lo que se contó.
          moves.push({ productId: l.productId, warehouse: "SALON", reason: "CONSUMPTION", delta: l.counted - n(p.stockSalon), counted: l.counted });
          if (l.restock > 0) {
            assertRancho(p, l.restock);
            moves.push({ productId: l.productId, warehouse: "RANCHO", reason: "TRANSFER", delta: -l.restock });
            moves.push({ productId: l.productId, warehouse: "SALON", reason: "TRANSFER", delta: l.restock });
          }
        }
        break;
      case "ADJUST":
        for (const l of input.lines) {
          const p = products.get(l.productId)!;
          const cur = l.warehouse === "SALON" ? n(p.stockSalon) : n(p.stockRancho);
          moves.push({ productId: l.productId, warehouse: l.warehouse, reason: "ADJUST", delta: l.counted - cur, counted: l.counted });
        }
        break;
    }
    await applyMoves(tx, op.id, moves, products);
    return op.id;
  });
  await checkLowStock(input.lines.map((l) => l.productId));
  return opId;
}

/** Anula una operación devolviendo cada movimiento a su depósito. */
export async function voidOperation(u: SessionUser, opId: string) {
  return prisma.$transaction(async (tx) => {
    const op = await tx.stockOperation.findUnique({ where: { id: opId }, include: { movements: true } });
    if (!op) throw new HttpError(404, "La operación no existe.");
    if (op.voidedAt) throw new HttpError(409, "La operación ya estaba anulada.");
    const products = await lockProducts(tx, op.movements.map((m) => m.productId));
    for (const p of products.values()) {
      const salon = round2(n(p.stockSalon) - op.movements.filter((m) => m.productId === p.id && m.warehouse === "SALON").reduce((a, m) => a + n(m.delta), 0));
      const rancho = round2(n(p.stockRancho) - op.movements.filter((m) => m.productId === p.id && m.warehouse === "RANCHO").reduce((a, m) => a + n(m.delta), 0));
      await tx.product.update({ where: { id: p.id }, data: { stockSalon: salon, stockRancho: rancho } });
    }
    return tx.stockOperation.update({ where: { id: opId }, data: { voidedAt: new Date(), voidedBy: u.name } });
  });
}

/** Avisa a administración cuando un producto queda por debajo del mínimo en el Rancho (una vez por día). */
export async function checkLowStock(productIds: string[]) {
  const low = await prisma.product.findMany({ where: { id: { in: productIds }, active: true, ranchoMin: { gt: 0 } } });
  const day = fmt(new Date(), "yyyy-MM-dd");
  for (const p of low) {
    if (n(p.stockRancho) >= n(p.ranchoMin)) continue;
    await notifyManagers({
      type: "STOCK_LOW",
      title: `Hay que comprar: ${p.name}`,
      body: `Quedan ${fQty(n(p.stockRancho))} ${p.unit} en el Rancho (mínimo ${fQty(n(p.ranchoMin))}).`,
      link: "/stock",
      dedupeKey: `stock-low:${p.id}:${day}`,
    }).catch(() => {});
  }
}

/** Guarda cómo figura cada producto en las facturas del proveedor. */
export async function saveAliases(list: { text: string; productId: string; factor: number }[]) {
  for (const a of list) {
    const text = normText(a.text).slice(0, 200);
    if (text.length < 3) continue;
    await prisma.productAlias.upsert({ where: { text }, create: { text, productId: a.productId, factor: a.factor }, update: { productId: a.productId, factor: a.factor } });
  }
}
