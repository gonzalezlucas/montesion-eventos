import { route, ok, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { zonedToUtc } from "@/lib/tz";
import { consumptionLines, listOperations } from "@/lib/stockServer";
import { round2 } from "@/lib/stock";

/** Consumo por evento (cierres no anulados) para los eventos de un mes: ?mes=2026-12 */
export const GET = route(async (req) => {
  const me = await requireApiUser(MANAGERS);
  const mes = new URL(req.url).searchParams.get("mes") || "";
  const m = /^(\d{4})-(\d{2})$/.exec(mes);
  if (!m) return fail(400, "Elegí un mes.");
  const y = Number(m[1]), mo = Number(m[2]);
  const from = zonedToUtc(`${m[1]}-${m[2]}-01`, "00:00");
  const next = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`;
  const to = zonedToUtc(next, "00:00");
  const ops = await listOperations(me, { type: "CLOSE", voidedAt: null, event: { startsAt: { gte: from, lt: to } } }, 300);
  const events = ops
    .map((o) => {
      const lines = consumptionLines(o).filter((l) => l.consumed !== 0);
      return { operationId: o.id, event: o.event!, closedAt: o.createdAt, actor: o.actor, lines, total: round2(lines.reduce((a, l) => a + (l.cost ?? 0), 0)) };
    })
    .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
  // Totales por producto en el mes
  const byProduct = new Map<string, { name: string; unit: string; consumed: number; cost: number }>();
  for (const e of events) for (const l of e.lines) {
    const t = byProduct.get(l.productId) ?? { name: l.name, unit: l.unit, consumed: 0, cost: 0 };
    t.consumed = round2(t.consumed + l.consumed);
    t.cost = round2(t.cost + (l.cost ?? 0));
    byProduct.set(l.productId, t);
  }
  return ok({
    events,
    products: [...byProduct.values()].sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name, "es")),
    total: round2(events.reduce((a, e) => a + e.total, 0)),
  });
});
