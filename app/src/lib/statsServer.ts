import "server-only";
import { prisma } from "./db";
import { fmt } from "./tz";
import { round2 } from "./stock";
import type { Prisma } from "@/generated/prisma/client";

const n = (d: Prisma.Decimal | number | null | undefined) => (d == null ? 0 : Number(d));

export type EventCostRow = {
  id: string; title: string; startsAt: Date; status: string; type: string;
  guests: number; present: number;
  services: number; drinks: number | null; drinkUnits: number | null; total: number;
  /** Base para "por invitado": presentes si se tomó asistencia, si no el listado. */
  heads: number;
};

export type ProductConsumption = { productId: string; name: string; unit: string; category: string; units: number; cost: number; events: number };

/** Junta todo lo necesario para el panel de estadísticas en un rango de fechas. */
export async function costStats(from: Date, to: Date) {
  const events = await prisma.event.findMany({
    where: { startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: "desc" },
    select: { id: true, title: true, startsAt: true, status: true, type: true, _count: { select: { guests: true, vendors: true } } },
  });
  const ids = events.map((e) => e.id);
  const [presentBy, expenseRows, closeOps] = await Promise.all([
    prisma.guest.groupBy({ by: ["eventId"], where: { eventId: { in: ids }, checkedInAt: { not: null } }, _count: true }),
    prisma.eventExpense.groupBy({ by: ["eventId", "category"], where: { eventId: { in: ids } }, _sum: { amount: true }, _count: true }),
    prisma.stockOperation.findMany({
      where: { type: "CLOSE", voidedAt: null, eventId: { in: ids } },
      select: {
        eventId: true,
        movements: { where: { reason: "CONSUMPTION" }, select: { delta: true, unitCost: true, productId: true, product: { select: { name: true, unit: true, category: true } } } },
      },
    }),
  ]);
  const present = new Map(presentBy.map((p) => [p.eventId, p._count]));

  // Gastos cargados
  const servicesBy = new Map<string, number>();
  const catMap = new Map<string, { category: string; amount: number; items: number; events: Set<string> }>();
  for (const r of expenseRows) {
    const a = n(r._sum.amount);
    servicesBy.set(r.eventId, round2((servicesBy.get(r.eventId) ?? 0) + a));
    const c = catMap.get(r.category) ?? { category: r.category, amount: 0, items: 0, events: new Set<string>() };
    c.amount = round2(c.amount + a);
    c.items += r._count;
    c.events.add(r.eventId);
    catMap.set(r.category, c);
  }

  // Bebida consumida (cierres del Salón)
  const drinksBy = new Map<string, { cost: number; units: number }>();
  const prodMap = new Map<string, ProductConsumption & { evs: Set<string> }>();
  for (const o of closeOps) {
    if (!o.eventId) continue;
    const t = drinksBy.get(o.eventId) ?? { cost: 0, units: 0 };
    for (const m of o.movements) {
      const units = -n(m.delta);
      const cost = units * n(m.unitCost);
      t.units = round2(t.units + units);
      t.cost = round2(t.cost + cost);
      const p = prodMap.get(m.productId) ?? { productId: m.productId, name: m.product.name, unit: m.product.unit, category: m.product.category || "Sin categoría", units: 0, cost: 0, events: 0, evs: new Set<string>() };
      p.units = round2(p.units + units);
      p.cost = round2(p.cost + cost);
      p.evs.add(o.eventId);
      prodMap.set(m.productId, p);
    }
    drinksBy.set(o.eventId, t);
  }

  const rows: EventCostRow[] = events.map((e) => {
    const services = servicesBy.get(e.id) ?? 0;
    const d = drinksBy.get(e.id);
    const pr = present.get(e.id) ?? 0;
    return {
      id: e.id, title: e.title, startsAt: e.startsAt, status: e.status, type: e.type,
      guests: e._count.guests, present: pr,
      services, drinks: d ? d.cost : null, drinkUnits: d ? d.units : null,
      total: round2(services + (d?.cost ?? 0)),
      heads: pr || e._count.guests,
    };
  });

  const products = [...prodMap.values()]
    .map(({ evs, ...p }) => ({ ...p, events: evs.size }))
    .filter((p) => p.units !== 0 || p.cost !== 0)
    .sort((a, b) => b.cost - a.cost || b.units - a.units);
  const drinkCats = new Map<string, { category: string; units: number; cost: number }>();
  for (const p of products) {
    const c = drinkCats.get(p.category) ?? { category: p.category, units: 0, cost: 0 };
    c.units = round2(c.units + p.units);
    c.cost = round2(c.cost + p.cost);
    drinkCats.set(p.category, c);
  }

  const active = rows.filter((r) => r.status !== "CANCELLED");
  const withCosts = active.filter((r) => r.total > 0);
  const closed = active.filter((r) => r.drinks != null);
  const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0));
  const servicesTotal = sum(rows.map((r) => r.services));
  const drinksTotal = sum(rows.map((r) => r.drinks ?? 0));
  const drinkUnits = sum(rows.map((r) => r.drinkUnits ?? 0));
  const headsWithCosts = withCosts.reduce((a, r) => a + r.heads, 0);
  const headsClosed = closed.reduce((a, r) => a + r.heads, 0);

  return {
    events,
    present,
    rows,
    categories: [...catMap.values()].map(({ events: evs, ...c }) => ({ ...c, events: evs.size })).sort((a, b) => b.amount - a.amount),
    products,
    drinkCategories: [...drinkCats.values()].sort((a, b) => b.cost - a.cost || b.units - a.units),
    totals: {
      services: servicesTotal,
      drinks: drinksTotal,
      all: round2(servicesTotal + drinksTotal),
      drinkUnits,
      eventsWithCosts: withCosts.length,
      eventsClosed: closed.length,
      avgPerEvent: withCosts.length ? round2((servicesTotal + drinksTotal) / withCosts.length) : 0,
      perHead: headsWithCosts ? round2(sum(withCosts.map((r) => r.total)) / headsWithCosts) : 0,
      drinksPerEvent: closed.length ? round2(drinksTotal / closed.length) : 0,
      drinksPerHead: headsClosed ? round2(drinksTotal / headsClosed) : 0,
      unitsPerHead: headsClosed ? round2(drinkUnits / headsClosed) : 0,
      headsClosed,
    },
    /** Por mes del año (1..12) */
    byMonth: Array.from({ length: 12 }, (_, i) => {
      const rs = rows.filter((r) => Number(fmt(r.startsAt, "M")) === i + 1);
      return { month: i + 1, services: sum(rs.map((r) => r.services)), drinks: sum(rs.map((r) => r.drinks ?? 0)), units: sum(rs.map((r) => r.drinkUnits ?? 0)), events: rs.filter((r) => r.status !== "CANCELLED").length };
    }),
  };
}
