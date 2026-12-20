import Link from "next/link";
import { requirePageUser, MANAGERS } from "@/lib/auth";
import { fmtDate, zonedToUtc, fmt } from "@/lib/tz";
import { EVENT_TYPES, EVENT_STATUS } from "@/lib/labels";
import { Stat, StatusBadge } from "@/components/ui";
import { cx } from "@/lib/cx";
import { HBars, VBars } from "@/components/stats/Bars";
import { costStats } from "@/lib/statsServer";
import { DRINKS_LABEL } from "@/lib/expenses";
import { fMoney, fQty, round2 } from "@/lib/stock";
import { BarChart3, Users, CheckCircle2, Percent, Wallet, Receipt, Wine, UserRound, Package, GlassWater, CalendarCheck } from "lucide-react";

export const metadata = { title: "Estadísticas" };

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const VIEWS = [["general", "General"], ["gastos", "Gastos"], ["bebidas", "Consumo de bebida"]] as const;
type View = (typeof VIEWS)[number][0];

/** botella → botellas · unidad → unidades */
const plural = (unit: string, q: number) => (q === 1 || !unit ? unit : /[aeiouáéó]$/i.test(unit) ? `${unit}s` : `${unit}es`);

/** $ 1,2 M · $ 350 mil · $ 12.000 — para etiquetas cortas sobre las barras. */
function fShort(v: number) {
  if (Math.abs(v) >= 1e6) return `$ ${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(v / 1e6)} M`;
  if (Math.abs(v) >= 1e4) return `$ ${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(v / 1e3)} mil`;
  return fMoney(v);
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ anio?: string; mes?: string; vista?: string }> }) {
  await requirePageUser(MANAGERS);
  const sp = await searchParams;
  const year = Number(sp.anio) || Number(fmt(new Date(), "yyyy"));
  const month = Number(sp.mes) >= 1 && Number(sp.mes) <= 12 ? Number(sp.mes) : null;
  const view: View = VIEWS.some(([k]) => k === sp.vista) ? (sp.vista as View) : "general";
  const pad = (m: number) => String(m).padStart(2, "0");
  const from = month ? zonedToUtc(`${year}-${pad(month)}-01`, "00:00") : zonedToUtc(`${year}-01-01`, "00:00");
  const to = month
    ? zonedToUtc(month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`, "00:00")
    : zonedToUtc(`${year + 1}-01-01`, "00:00");
  const s = await costStats(from, to);
  const period = month ? `${MONTHS_LONG[month - 1]} ${year}` : String(year);
  const href = (p: { anio?: number; mes?: number | null; vista?: View }) => {
    const q = new URLSearchParams();
    q.set("anio", String(p.anio ?? year));
    const m = p.mes === undefined ? month : p.mes;
    if (m) q.set("mes", String(m));
    const v = p.vista ?? view;
    if (v !== "general") q.set("vista", v);
    return `/estadisticas?${q}`;
  };
  const pill = (active: boolean) => cx("rounded-lg px-3 py-1.5 text-sm whitespace-nowrap", active ? "bg-ink text-cream" : "text-ink/70 hover:bg-sand");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-semibold">Estadísticas</h1>
        <div className="flex gap-1 rounded-xl bg-surface p-1 ring-1 ring-line">
          {[year - 1, year, year + 1].map((y) => (
            <Link key={y} href={href({ anio: y })} className={pill(y === year)}>{y}</Link>
          ))}
        </div>
      </div>

      <div className="grid gap-3">
        <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          <div className="flex w-max gap-1 rounded-xl bg-surface p-1 ring-1 ring-line">
            {VIEWS.map(([k, l]) => (
              <Link key={k} href={href({ vista: k })} className={cx("flex min-h-10 items-center rounded-lg px-4 text-sm whitespace-nowrap", view === k ? "bg-ink text-cream" : "text-ink/70 hover:bg-sand")}>{l}</Link>
            ))}
          </div>
        </div>
        <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          <div className="flex w-max gap-1">
            <Link href={href({ mes: null })} className={pill(!month)}>Todo el año</Link>
            {MONTHS.map((m, i) => (
              <Link key={m} href={href({ mes: i + 1 })} className={pill(month === i + 1)}>{m}</Link>
            ))}
          </div>
        </div>
      </div>

      {view === "general" && <General s={s} year={year} month={month} period={period} />}
      {view === "gastos" && <Costs s={s} month={month} period={period} />}
      {view === "bebidas" && <Drinks s={s} month={month} period={period} />}
    </div>
  );
}

type S = Awaited<ReturnType<typeof costStats>>;

function General({ s, year, month, period }: { s: S; year: number; month: number | null; period: string }) {
  const events = s.events;
  const done = events.filter((e) => e.status === "DONE");
  const guestsDone = done.reduce((a, e) => a + e._count.guests, 0);
  const presentDone = done.reduce((a, e) => a + (s.present.get(e.id) ?? 0), 0);
  const byType = Object.entries(EVENT_TYPES).map(([k, l]) => [k, l, events.filter((e) => e.type === k && e.status !== "CANCELLED").length] as const).filter(([, , n]) => n > 0);
  const totalTyped = byType.reduce((a, [, , n]) => a + n, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Eventos ${period}`} value={events.filter((e) => e.status !== "CANCELLED").length} icon={<BarChart3 className="size-5" />} />
        <Stat label="Eventos realizados" value={done.length} icon={<CheckCircle2 className="size-5" />} tone="ok" />
        <Stat label="Invitados en eventos realizados" value={guestsDone} icon={<Users className="size-5" />} />
        <Stat label="Asistencia promedio" value={`${guestsDone ? Math.round((presentDone / guestsDone) * 100) : 0}%`} icon={<Percent className="size-5" />} tone="ok" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {!month && (
          <section className="card p-5">
            <h2 className="mb-4 text-2xl font-semibold">Eventos por mes</h2>
            <VBars items={s.byMonth.map((m) => ({ key: String(m.month), label: MONTHS[m.month - 1], value: m.events, display: String(m.events), tip: `${MONTHS_LONG[m.month - 1]} ${year}: ${m.events} ${m.events === 1 ? "evento" : "eventos"}` }))} />
          </section>
        )}
        <section className={cx("card p-5", month != null && "lg:col-span-2")}>
          <h2 className="mb-4 text-2xl font-semibold">Por tipo de evento</h2>
          <HBars total={totalTyped} items={byType.map(([k, l, n]) => ({ key: k, label: l, value: n, display: String(n) }))} />
        </section>
      </div>
      <section className="card overflow-x-auto">
        <h2 className="border-b border-line px-5 py-4 text-2xl font-semibold">Resumen por evento</h2>
        <table className="table-base">
          <thead><tr><th>Fecha</th><th>Evento</th><th>Estado</th><th>Invitados</th><th>Presentes</th><th>Ausentes</th><th>Proveedores</th><th>Asistencia</th></tr></thead>
          <tbody>
            {events.map((e) => {
              const p = s.present.get(e.id) ?? 0;
              return (
                <tr key={e.id} className="hover:bg-cream">
                  <td className="whitespace-nowrap">{fmtDate(e.startsAt)}</td>
                  <td><Link href={`/eventos/${e.id}?tab=informes`} className="font-medium hover:text-gold">{e.title}</Link></td>
                  <td><StatusBadge value={e.status} label={EVENT_STATUS[e.status]} /></td>
                  <td>{e._count.guests}</td><td>{p}</td><td>{e._count.guests - p}</td><td>{e._count.vendors}</td>
                  <td>{e._count.guests ? `${Math.round((p / e._count.guests) * 100)}%` : "—"}</td>
                </tr>
              );
            })}
            {!events.length && <tr><td colSpan={8} className="py-8 text-center text-muted">No hay eventos en {period}.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}

function Costs({ s, month, period }: { s: S; month: number | null; period: string }) {
  const t = s.totals;
  const cats = [
    ...s.categories.map((c) => ({ key: c.category, label: c.category, value: c.amount, display: fMoney(c.amount), tip: `${c.items} ${c.items === 1 ? "ítem" : "ítems"} en ${c.events} ${c.events === 1 ? "evento" : "eventos"} · promedio ${fMoney(round2(c.amount / Math.max(1, c.events)))} por evento` })),
    ...(t.drinks ? [{ key: "__drinks", label: DRINKS_LABEL, value: t.drinks, display: fMoney(t.drinks), tip: `${fQty(t.drinkUnits)} unidades en ${t.eventsClosed} ${t.eventsClosed === 1 ? "evento" : "eventos"} con cierre` }] : []),
  ].sort((a, b) => b.value - a.value);
  const rows = s.rows.filter((r) => r.status !== "CANCELLED");
  const ranked = [...rows].filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
  const missingDrinks = rows.filter((r) => r.status === "DONE" && r.drinks == null).length;
  const missingServices = rows.filter((r) => r.status === "DONE" && r.services === 0).length;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gasto total" value={fMoney(t.all)} icon={<Wallet className="size-5" />} />
        <Stat label="Personal y servicios" value={fMoney(t.services)} icon={<Receipt className="size-5" />} />
        <Stat label={DRINKS_LABEL} value={fMoney(t.drinks)} icon={<Wine className="size-5" />} />
        <Stat label={`Promedio por evento (${t.eventsWithCosts})`} value={fMoney(t.avgPerEvent)} icon={<CalendarCheck className="size-5" />} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Costo por invitado" value={t.perHead ? fMoney(t.perHead) : "—"} icon={<UserRound className="size-5" />} tone="ok" />
        <Stat label="Bebida sobre el total" value={t.all ? `${Math.round((t.drinks / t.all) * 100)}%` : "—"} icon={<Percent className="size-5" />} />
        <Stat label="Sin gastos cargados" value={missingServices} icon={<Receipt className="size-5" />} tone={missingServices ? "warn" : "ok"} />
        <Stat label="Sin cierre de bebida" value={missingDrinks} icon={<Wine className="size-5" />} tone={missingDrinks ? "warn" : "ok"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {!month ? (
          <section className="card p-5">
            <h2 className="text-2xl font-semibold">Gasto por mes</h2>
            <p className="mb-4 text-sm text-muted">Personal y servicios más bebida consumida. Pasá el mouse por una barra para ver el detalle.</p>
            <VBars
              empty="Todavía no hay gastos en el año."
              items={s.byMonth.map((m) => ({
                key: String(m.month), label: MONTHS[m.month - 1], value: round2(m.services + m.drinks), display: fShort(m.services + m.drinks),
                tip: (
                  <>
                    <div className="font-medium capitalize">{MONTHS_LONG[m.month - 1]}: {fMoney(m.services + m.drinks)}</div>
                    <div>Personal y servicios: {fMoney(m.services)}</div>
                    <div>Bebida: {fMoney(m.drinks)}</div>
                    <div>{m.events} {m.events === 1 ? "evento" : "eventos"}</div>
                  </>
                ),
              }))}
            />
          </section>
        ) : (
          <section className="card p-5">
            <h2 className="mb-4 text-2xl font-semibold">Eventos más costosos</h2>
            <HBars empty="Todavía no hay gastos en el mes." items={ranked.slice(0, 8).map((r) => ({ key: r.id, label: `${fmtDate(r.startsAt)} · ${r.title}`, value: r.total, display: fMoney(r.total) }))} />
          </section>
        )}
        <section className="card p-5">
          <h2 className="text-2xl font-semibold">Gasto por rubro</h2>
          <p className="mb-4 text-sm text-muted">Total {period}: {fMoney(t.all)}</p>
          <HBars total={t.all} empty="Todavía no hay gastos cargados." items={cats} />
        </section>
      </div>

      {s.categories.length > 0 && (
        <section className="card overflow-x-auto">
          <h2 className="border-b border-line px-5 py-4 text-2xl font-semibold">Rubros</h2>
          <table className="table-base">
            <thead><tr><th>Rubro</th><th className="text-right">Eventos</th><th className="text-right">Ítems</th><th className="text-right">Total</th><th className="text-right">Promedio por evento</th><th className="text-right">% del gasto</th></tr></thead>
            <tbody>
              {s.categories.map((c) => (
                <tr key={c.category} className="hover:bg-cream">
                  <td className="font-medium">{c.category}</td>
                  <td className="text-right tabular-nums">{c.events}</td>
                  <td className="text-right tabular-nums">{c.items}</td>
                  <td className="text-right tabular-nums">{fMoney(c.amount)}</td>
                  <td className="text-right tabular-nums">{fMoney(round2(c.amount / Math.max(1, c.events)))}</td>
                  <td className="text-right tabular-nums">{t.all ? `${Math.round((c.amount / t.all) * 100)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card overflow-x-auto">
        <h2 className="border-b border-line px-5 py-4 text-2xl font-semibold">Gasto por evento</h2>
        <table className="table-base">
          <thead><tr><th>Fecha</th><th>Evento</th><th>Estado</th><th className="text-right">Invitados</th><th className="text-right">Personal y servicios</th><th className="text-right">Bebida</th><th className="text-right">Total</th><th className="text-right">Por invitado</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-cream">
                <td className="whitespace-nowrap">{fmtDate(r.startsAt)}</td>
                <td><Link href={`/eventos/${r.id}?tab=gastos`} className="font-medium hover:text-gold">{r.title}</Link></td>
                <td><StatusBadge value={r.status} label={EVENT_STATUS[r.status as keyof typeof EVENT_STATUS]} /></td>
                <td className="text-right tabular-nums">{r.present ? `${r.present} de ${r.guests}` : r.guests}</td>
                <td className="text-right tabular-nums">{r.services ? fMoney(r.services) : <span className="text-muted">—</span>}</td>
                <td className="text-right tabular-nums">{r.drinks != null ? fMoney(r.drinks) : <span className="text-muted" title="Falta el cierre del Salón">sin cierre</span>}</td>
                <td className="text-right font-medium tabular-nums">{r.total ? fMoney(r.total) : "—"}</td>
                <td className="text-right tabular-nums">{r.total && r.heads ? fMoney(round2(r.total / r.heads)) : "—"}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="py-8 text-center text-muted">No hay eventos en {period}.</td></tr>}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="font-medium">
                <td colSpan={4} className="text-right">Total</td>
                <td className="text-right tabular-nums">{fMoney(t.services)}</td>
                <td className="text-right tabular-nums">{fMoney(t.drinks)}</td>
                <td className="text-right tabular-nums">{fMoney(t.all)}</td>
                <td className="text-right tabular-nums">{t.perHead ? fMoney(t.perHead) : "—"}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </section>
      <p className="text-sm text-muted">
        El costo por invitado usa los presentes cuando se tomó asistencia y, si no, el total del listado. La bebida es la que se consumió del Salón según el cierre de cada evento, valorizada al costo de ese momento.
      </p>
    </>
  );
}

function Drinks({ s, month, period }: { s: S; month: number | null; period: string }) {
  const t = s.totals;
  const closed = s.rows.filter((r) => r.drinks != null && r.status !== "CANCELLED");
  const pending = s.rows.filter((r) => r.status === "DONE" && r.drinks == null);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Unidades consumidas" value={fQty(t.drinkUnits)} icon={<GlassWater className="size-5" />} />
        <Stat label="Costo de la bebida" value={fMoney(t.drinks)} icon={<Wine className="size-5" />} />
        <Stat label={`Promedio por evento (${t.eventsClosed})`} value={t.eventsClosed ? fMoney(t.drinksPerEvent) : "—"} icon={<CalendarCheck className="size-5" />} />
        <Stat label={t.headsClosed ? `Por invitado · ${fQty(t.unitsPerHead)} unidades` : "Por invitado"} value={t.headsClosed ? fMoney(t.drinksPerHead) : "—"} icon={<UserRound className="size-5" />} tone="ok" />
      </div>
      {pending.length > 0 && (
        <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
          {pending.length === 1 ? "Hay 1 evento realizado" : `Hay ${pending.length} eventos realizados`} sin cierre de bebida, así que no entran en estos números:{" "}
          {pending.slice(0, 4).map((r, i) => (
            <span key={r.id}>{i > 0 && ", "}<Link className="underline" href={`/eventos/${r.id}?tab=bebidas`}>{r.title}</Link></span>
          ))}
          {pending.length > 4 && "…"}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {!month ? (
          <section className="card p-5">
            <h2 className="text-2xl font-semibold">Costo de bebida por mes</h2>
            <p className="mb-4 text-sm text-muted">Pasá el mouse por una barra para ver las unidades.</p>
            <VBars
              empty="Todavía no hay cierres de bebida en el año."
              items={s.byMonth.map((m) => ({
                key: String(m.month), label: MONTHS[m.month - 1], value: m.drinks, display: fShort(m.drinks),
                tip: <><div className="font-medium capitalize">{MONTHS_LONG[m.month - 1]}: {fMoney(m.drinks)}</div><div>{fQty(m.units)} unidades</div></>,
              }))}
            />
          </section>
        ) : (
          <section className="card p-5">
            <h2 className="mb-4 text-2xl font-semibold">Eventos con más consumo</h2>
            <HBars empty="Todavía no hay cierres en el mes." items={[...closed].sort((a, b) => (b.drinks ?? 0) - (a.drinks ?? 0)).slice(0, 8).map((r) => ({ key: r.id, label: `${fmtDate(r.startsAt)} · ${r.title}`, value: r.drinks ?? 0, display: fMoney(r.drinks) }))} />
          </section>
        )}
        <section className="card p-5">
          <h2 className="text-2xl font-semibold">Por tipo de bebida</h2>
          <p className="mb-4 text-sm text-muted">Según la categoría de cada producto.</p>
          <HBars
            total={t.drinks}
            empty="Todavía no hay consumo registrado."
            items={s.drinkCategories.map((c) => ({ key: c.category, label: c.category, value: c.cost, display: fMoney(c.cost), tip: `${fQty(c.units)} unidades` }))}
          />
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-4 text-2xl font-semibold">Productos más consumidos</h2>
          <HBars limit={10} empty="Todavía no hay consumo registrado." items={[...s.products].sort((a, b) => b.units - a.units).map((p) => ({ key: p.productId, label: p.name, value: p.units, display: `${fQty(p.units)} ${plural(p.unit, p.units)}`, tip: `${fMoney(p.cost)} · en ${p.events} ${p.events === 1 ? "evento" : "eventos"}` }))} />
        </section>
        <section className="card p-5">
          <h2 className="mb-4 text-2xl font-semibold">Productos que más cuestan</h2>
          <HBars limit={10} total={t.drinks} empty="Todavía no hay consumo registrado." items={s.products.map((p) => ({ key: p.productId, label: p.name, value: p.cost, display: fMoney(p.cost), tip: `${fQty(p.units)} ${plural(p.unit, p.units)}` }))} />
        </section>
      </div>

      {s.products.length > 0 && (
        <section className="card overflow-x-auto">
          <h2 className="border-b border-line px-5 py-4 text-2xl font-semibold">Consumo por producto</h2>
          <table className="table-base">
            <thead><tr><th>Producto</th><th>Tipo</th><th className="text-right">Consumido</th><th className="text-right">Costo</th><th className="text-right">Promedio por evento</th><th className="text-right">Cada 100 invitados</th><th className="text-right">% del costo</th></tr></thead>
            <tbody>
              {s.products.map((p) => (
                <tr key={p.productId} className="hover:bg-cream">
                  <td className="font-medium">{p.name}</td>
                  <td className="text-muted">{p.category}</td>
                  <td className="text-right tabular-nums">{fQty(p.units)} {plural(p.unit, p.units)}</td>
                  <td className="text-right tabular-nums">{fMoney(p.cost)}</td>
                  <td className="text-right tabular-nums">{fQty(round2(p.units / Math.max(1, t.eventsClosed)))}</td>
                  <td className="text-right tabular-nums">{t.headsClosed ? fQty(round2((p.units / t.headsClosed) * 100)) : "—"}</td>
                  <td className="text-right tabular-nums">{t.drinks ? `${Math.round((p.cost / t.drinks) * 100)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card overflow-x-auto">
        <h2 className="border-b border-line px-5 py-4 text-2xl font-semibold">Consumo por evento</h2>
        <table className="table-base">
          <thead><tr><th>Fecha</th><th>Evento</th><th className="text-right">Invitados</th><th className="text-right">Unidades</th><th className="text-right">Costo</th><th className="text-right">Unidades por invitado</th><th className="text-right">Costo por invitado</th></tr></thead>
          <tbody>
            {closed.map((r) => (
              <tr key={r.id} className="hover:bg-cream">
                <td className="whitespace-nowrap">{fmtDate(r.startsAt)}</td>
                <td><Link href={`/eventos/${r.id}?tab=bebidas`} className="font-medium hover:text-gold">{r.title}</Link></td>
                <td className="text-right tabular-nums">{r.present ? `${r.present} de ${r.guests}` : r.guests}</td>
                <td className="text-right tabular-nums">{fQty(r.drinkUnits)}</td>
                <td className="text-right tabular-nums">{fMoney(r.drinks)}</td>
                <td className="text-right tabular-nums">{r.heads ? fQty(round2((r.drinkUnits ?? 0) / r.heads)) : "—"}</td>
                <td className="text-right tabular-nums">{r.heads ? fMoney(round2((r.drinks ?? 0) / r.heads)) : "—"}</td>
              </tr>
            ))}
            {!closed.length && <tr><td colSpan={7} className="py-8 text-center text-muted">No hay cierres de bebida en {period}.</td></tr>}
          </tbody>
        </table>
      </section>
      <p className="flex items-center gap-1.5 text-sm text-muted">
        <Package className="size-4" /> El consumo sale del conteo del Salón al cierre de cada evento (lo que debería haber menos lo que quedó). Se carga en la solapa Bebidas del evento o desde la tablet.
      </p>
    </>
  );
}
