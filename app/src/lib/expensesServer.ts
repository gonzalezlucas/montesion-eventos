import "server-only";
import { prisma } from "./db";
import type { EventExpense, Prisma } from "@/generated/prisma/client";
import { round2 } from "./stock";
import type { EventExpensesState, ExpenseVM } from "./expenses";

const n = (d: Prisma.Decimal | number | null | undefined) => (d == null ? 0 : Number(d));

export function expenseVM(e: EventExpense): ExpenseVM {
  return {
    id: e.id, category: e.category, detail: e.detail, quantity: n(e.quantity), unitAmount: n(e.unitAmount),
    amount: n(e.amount), paid: e.paid, notes: e.notes, updatedBy: e.updatedBy, createdAt: e.createdAt.toISOString(),
  };
}

/**
 * Costo de la bebida consumida por evento, a partir de los cierres de stock no anulados.
 * El consumo de un producto es lo que debería haber en el Salón menos lo que se contó,
 * valorizado al costo del producto en el momento del cierre.
 */
export async function drinksByEvent(eventIds: string[]) {
  const out = new Map<string, { total: number; units: number; closedAt: Date }>();
  if (!eventIds.length) return out;
  const ops = await prisma.stockOperation.findMany({
    where: { type: "CLOSE", voidedAt: null, eventId: { in: eventIds } },
    select: { eventId: true, createdAt: true, movements: { where: { reason: "CONSUMPTION" }, select: { delta: true, unitCost: true } } },
  });
  for (const o of ops) {
    if (!o.eventId) continue;
    const t = out.get(o.eventId) ?? { total: 0, units: 0, closedAt: o.createdAt };
    for (const m of o.movements) {
      t.units = round2(t.units - n(m.delta));
      t.total = round2(t.total - n(m.delta) * n(m.unitCost));
    }
    out.set(o.eventId, t);
  }
  return out;
}

export async function eventExpensesState(eventId: string): Promise<EventExpensesState> {
  const [rows, drinks, guests, present, cats] = await Promise.all([
    prisma.eventExpense.findMany({ where: { eventId }, orderBy: [{ category: "asc" }, { createdAt: "asc" }] }),
    drinksByEvent([eventId]),
    prisma.guest.count({ where: { eventId } }),
    prisma.guest.count({ where: { eventId, checkedInAt: { not: null } } }),
    prisma.eventExpense.groupBy({ by: ["category"], _count: true, orderBy: { _count: { category: "desc" } }, take: 40 }),
  ]);
  const items = rows.map(expenseVM);
  const byCat = new Map<string, { category: string; amount: number; count: number }>();
  for (const e of items) {
    const c = byCat.get(e.category) ?? { category: e.category, amount: 0, count: 0 };
    c.amount = round2(c.amount + e.amount);
    c.count++;
    byCat.set(e.category, c);
  }
  const servicesTotal = round2(items.reduce((a, e) => a + e.amount, 0));
  const d = drinks.get(eventId);
  return {
    items,
    byCategory: [...byCat.values()].sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category, "es")),
    servicesTotal,
    paidTotal: round2(items.filter((e) => e.paid).reduce((a, e) => a + e.amount, 0)),
    drinks: d ? { total: d.total, units: d.units, closedAt: d.closedAt.toISOString() } : null,
    total: round2(servicesTotal + (d?.total ?? 0)),
    guests,
    present,
    knownCategories: cats.map((c) => c.category),
  };
}
