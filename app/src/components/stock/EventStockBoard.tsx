"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, CheckCircle2, ClipboardList, PackageCheck, RotateCcw, Undo2, Wine, AlertTriangle } from "lucide-react";
import { api, fDateTime } from "@/lib/client";
import { Empty, Modal, Spinner, useToast, cx, confirmDialog } from "@/components/ui";
import {
  fMoney, fQty, missingInSalon, parseQty, round2, suggestedTransfer,
  type EventStockState, type ProductVM,
} from "@/lib/stock";
import { QtyInput } from "./QtyInput";

const byCategory = (products: ProductVM[]) => {
  const groups = new Map<string, ProductVM[]>();
  for (const p of products) {
    const k = p.category || "Otros";
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return [...groups.entries()];
};

/**
 * Bebidas de un evento: antes de empezar se completa el Salón desde el Rancho;
 * al terminar se cuenta lo que quedó en el Salón (eso da el consumo) y se repone.
 */
export function EventStockBoard({ eventId, mode }: { eventId: string; mode: "admin" | "kiosk" }) {
  const [s, setS] = useState<EventStockState | null>(null);
  const [step, setStep] = useState<"prep" | "close">("prep");
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const r = await api<EventStockState>(`/api/events/${eventId}/stock`);
      setS(r);
      return r;
    } catch (e) {
      toast("error", (e as Error).message);
      return null;
    }
  }, [eventId, toast]);

  useEffect(() => {
    load().then((r) => {
      // Arranca en «Antes del evento»; sólo pasa a «Al terminar» si el cierre ya está cargado
      // o si la fiesta ya terminó (hora de fin, o 6 horas después del inicio si no tiene).
      if (r && (r.close || new Date(r.event.endsAt).getTime() < Date.now())) setStep("close");
    });
  }, [load]);

  if (!s) return <div className="flex justify-center py-16"><Spinner className="size-8 text-gold" /></div>;

  if (!s.products.length)
    return (
      <div className="card">
        <Empty icon={<Wine className="size-10" />} title="Todavía no hay bebidas cargadas"
          text={s.canVoid ? "Cargá los productos y el stock de cada depósito en Stock de bebidas." : "Pedile a la administración que cargue los productos en Stock de bebidas."}
          action={s.canVoid && mode === "admin" ? <Link href="/stock?tab=productos" className="btn-gold">Ir a Stock de bebidas</Link> : undefined} />
      </div>
    );

  const disabled = s.event.status === "CANCELLED";
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-surface p-1.5 ring-1 ring-line">
        {([
          ["prep", "1. Antes del evento", "Contar y completar el salón", ArrowRightLeft],
          ["close", "2. Al terminar", "Contar lo que quedó", ClipboardList],
        ] as const).map(([k, t, sub, Icon]) => (
          <button key={k} onClick={() => setStep(k)}
            className={cx("flex min-h-14 items-center gap-2 rounded-xl px-3 text-left transition sm:min-h-16 sm:gap-3 sm:px-4", step === k ? "bg-ink text-cream" : "text-ink/75 hover:bg-sand")}>
            <Icon className="size-6 shrink-0" />
            <span className="min-w-0"><span className="block font-medium leading-tight">{t}</span><span className="hidden truncate text-sm opacity-75 sm:block">{sub}</span></span>
            {k === "close" && s.close && <CheckCircle2 className="ml-auto size-5 shrink-0 text-ok" />}
          </button>
        ))}
      </div>
      {disabled && <p className="rounded-xl bg-bad-soft px-4 py-3 text-bad">El evento está cancelado: no se pueden registrar movimientos.</p>}
      {step === "prep" ? <PrepStep s={s} eventId={eventId} reload={load} disabled={disabled} /> : <CloseStep s={s} eventId={eventId} reload={load} disabled={disabled} mode={mode} />}
    </div>
  );
}

function PrepStep({ s, eventId, reload, disabled }: { s: EventStockState; eventId: string; reload: () => Promise<unknown>; disabled: boolean }) {
  const [counting, setCounting] = useState(false);
  const missing = s.products.filter((p) => missingInSalon(p) > 0);

  if (counting) return <PreCount s={s} eventId={eventId} reload={reload} disabled={disabled} onDone={() => setCounting(false)} />;

  return (
    <div className="grid gap-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <ClipboardList className="size-6 shrink-0 text-gold" />
        <p className="min-w-48 flex-1 text-sm text-ink/80">¿Querés asegurarte de lo que hay? Contá el salón antes de pasar mercadería: si falta algo, se corrige y no se carga como consumo de esta fiesta.</p>
        <button className="btn-outline min-h-12" onClick={() => setCounting(true)} disabled={disabled}><ClipboardList className="size-4" /> Contar el salón</button>
      </div>
      {missing.length === 0 ? (
        <div className="card flex items-center gap-4 p-6">
          <PackageCheck className="size-10 shrink-0 text-ok" />
          <div>
            <h2 className="text-2xl font-semibold">El salón está completo</h2>
            <p className="text-muted">Todos los productos llegaron a su objetivo. No hace falta pasar nada desde el Rancho.</p>
          </div>
        </div>
      ) : (
        <TransferPanel s={s} eventId={eventId} reload={reload} disabled={disabled}
          title="Pasar del Rancho al Salón" subtitle="Esto es lo que falta para que el salón quede completo. Revisá las cantidades que pasás y confirmá." />
      )}
      <History title="Conteos y pases de este evento" ops={s.preps} canVoid={s.canVoid} reload={reload} />
    </div>
  );
}

/** Lista de lo que falta en el Salón para llegar al objetivo, con lo que se pasa desde el Rancho. */
function TransferPanel({ s, eventId, reload, disabled, title, subtitle, onDone }: {
  s: EventStockState; eventId: string; reload: () => Promise<unknown>; disabled: boolean; title: string; subtitle: string; onDone?: () => void;
}) {
  const toast = useToast();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const missing = s.products.filter((p) => missingInSalon(p) > 0);
  const value = (p: ProductVM) => qty[p.id] ?? fQty(suggestedTransfer(p)).replace(/\./g, "");

  const confirm = async () => {
    const lines = missing.map((p) => ({ productId: p.id, quantity: parseQty(value(p)) ?? 0 })).filter((l) => l.quantity > 0);
    const over = missing.find((p) => (parseQty(value(p)) ?? 0) > p.stockRancho);
    if (over) return toast("error", `En el Rancho hay ${fQty(over.stockRancho)} ${over.unit} de ${over.name}.`);
    if (!lines.length) return toast("info", "No hay cantidades para pasar.");
    setBusy(true);
    try {
      await api("/api/stock/operations", { body: { type: "PREP", eventId, lines } });
      toast("ok", "Listo: el pase al salón quedó registrado.");
      setQty({});
      await reload();
      onDone?.();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!missing.length) return null;
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line p-5">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <p className="text-muted">{subtitle}</p>
      </div>
      <div className="divide-y divide-line">
        {byCategory(missing).map(([cat, items]) => (
          <div key={cat}>
            <div className="bg-cream px-5 py-2 text-xs font-semibold tracking-wider text-muted uppercase">{cat}</div>
            {items.map((p) => {
              const v = parseQty(value(p)) ?? 0;
              const short = p.stockRancho < missingInSalon(p);
              return (
                <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                  <div className="min-w-44 flex-1">
                    <div className="text-lg font-medium">{p.name}</div>
                    <div className="text-sm text-muted">
                      Salón {fQty(p.stockSalon)} / objetivo {fQty(p.salonTarget)} · faltan <b className="text-ink">{fQty(missingInSalon(p))}</b> {p.unit}
                    </div>
                    <div className={cx("text-sm", short ? "text-warn" : "text-muted")}>
                      Rancho: {fQty(p.stockRancho)} {p.unit}{short && " · no alcanza para completar"}
                    </div>
                  </div>
                  <QtyInput big label={p.name} value={value(p)} onChange={(x) => setQty((q) => ({ ...q, [p.id]: x }))} invalid={v > p.stockRancho} disabled={disabled} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface p-4">
        <button className="btn-gold min-h-14 px-6 text-base" onClick={confirm} disabled={busy || disabled}>
          {busy ? <Spinner /> : <ArrowRightLeft className="size-5" />} Confirmar pase al salón
        </button>
      </div>
    </section>
  );
}

function PreCount({ s, eventId, reload, disabled, onDone }: { s: EventStockState; eventId: string; reload: () => Promise<unknown>; disabled: boolean; onDone: () => void }) {
  const toast = useToast();
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const products = s.products.filter((p) => p.salonTarget > 0 || p.stockSalon > 0);
  const pending = products.filter((p) => parseQty(counted[p.id]) == null);
  const save = async () => {
    setTried(true);
    if (pending.length) return toast("error", `Falta contar ${pending.length === 1 ? pending[0].name : `${pending.length} productos`}. Si no hay, poné 0.`);
    const diffs = products.filter((p) => parseQty(counted[p.id]) !== p.stockSalon);
    setBusy(true);
    try {
      if (diffs.length)
        await api("/api/stock/operations", {
          body: { type: "ADJUST", eventId, notes: "Conteo del salón antes del evento", lines: diffs.map((p) => ({ productId: p.id, warehouse: "SALON", counted: parseQty(counted[p.id]) })) },
        });
      toast("ok", diffs.length ? `Conteo guardado: ${diffs.length} producto${diffs.length === 1 ? "" : "s"} con diferencia.` : "Conteo guardado: todo coincide.");
      await reload();
      onDone();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line p-5">
        <h2 className="text-2xl font-semibold">Contar el salón antes de la fiesta</h2>
        <p className="text-muted">Anotá cuánto hay de cada producto en el salón. Después se calcula lo que falta pasar desde el Rancho.</p>
      </div>
      <div className="divide-y divide-line">
        {byCategory(products).map(([cat, items]) => (
          <div key={cat}>
            <div className="bg-cream px-5 py-2 text-xs font-semibold tracking-wider text-muted uppercase">{cat}</div>
            {items.map((p) => {
              const c = parseQty(counted[p.id]);
              return (
                <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                  <div className="min-w-44 flex-1">
                    <div className="text-lg font-medium">{p.name}</div>
                    <div className="text-sm text-muted">
                      Según el sistema: {fQty(p.stockSalon)} {p.unit} · objetivo: {fQty(p.salonTarget)}
                      {c != null && c !== p.stockSalon && <b className={cx("ml-2", c < p.stockSalon ? "text-warn" : "text-ok")}>{c < p.stockSalon ? `faltan ${fQty(p.stockSalon - c)}` : `sobran ${fQty(c - p.stockSalon)}`}</b>}
                    </div>
                  </div>
                  <QtyInput big label={`${p.name}, cuántos hay`} placeholder="?" value={counted[p.id] ?? ""} invalid={tried && c == null}
                    onChange={(x) => setCounted((q) => ({ ...q, [p.id]: x }))} disabled={disabled} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
        <button className="btn-ghost" onClick={onDone}>Cancelar</button>
        <button className="btn-gold min-h-14 px-6 text-base" onClick={save} disabled={busy || disabled}>
          {busy ? <Spinner /> : <ClipboardList className="size-5" />} Guardar conteo
        </button>
      </div>
    </section>
  );
}

function CloseStep({ s, eventId, reload, disabled, mode }: { s: EventStockState; eventId: string; reload: () => Promise<unknown>; disabled: boolean; mode: "admin" | "kiosk" }) {
  const toast = useToast();
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [askRestock, setAskRestock] = useState(false);
  // Sólo se cuentan los productos que forman parte del salón (con objetivo o con algo en el salón).
  const products = useMemo(() => s.products.filter((p) => p.salonTarget > 0 || p.stockSalon > 0), [s.products]);

  if (s.close) return <CloseSummary s={s} eventId={eventId} reload={reload} mode={mode} disabled={disabled} askRestock={askRestock} onAsked={() => setAskRestock(false)} />;

  const row = (p: ProductVM) => {
    const c = parseQty(counted[p.id]);
    return { c, consumed: c == null ? null : round2(p.stockSalon - c) };
  };
  const pending = products.filter((p) => row(p).c == null);
  const totalCost = s.canSeeCosts ? products.reduce((a, p) => a + Math.max(0, row(p).consumed ?? 0) * (p.unitCost ?? 0), 0) : null;

  const submit = async () => {
    setTried(true);
    if (pending.length) return toast("error", `Falta contar ${pending.length === 1 ? pending[0].name : `${pending.length} productos`}. Si no quedó nada, poné 0.`);
    const surplus = products.filter((p) => (row(p).consumed ?? 0) < 0);
    if (surplus.length && !confirmDialog(`Contaste más de lo que debería haber en: ${surplus.map((p) => p.name).join(", ")}. ¿Confirmás el conteo igual?`)) return;
    setBusy(true);
    try {
      await api("/api/stock/operations", { body: { type: "CLOSE", eventId, lines: products.map((p) => ({ productId: p.id, counted: row(p).c!, restock: 0 })) } });
      const r = await reload();
      // Si queda algo para reponer se pregunta en un cartel; si no, sólo se confirma.
      const st = r as EventStockState | null;
      if (st?.products.some((p) => missingInSalon(p) > 0 && p.stockRancho > 0)) setAskRestock(true);
      else toast("ok", "Conteo final guardado.");
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!products.length)
    return <div className="card"><Empty icon={<Wine className="size-10" />} title="No hay productos en el salón" text="Definí el objetivo del salón de cada producto en Stock de bebidas." /></div>;

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line p-5">
        <h2 className="text-2xl font-semibold">Contar lo que quedó en el Salón</h2>
        <p className="text-muted">Contá cada producto en el salón y anotá cuánto quedó. La diferencia con lo que debería haber es el consumo del evento.</p>
      </div>
      <div className="hidden grid-cols-[1fr_auto_7rem] items-center gap-4 border-b border-line bg-cream px-5 py-2 text-xs font-semibold tracking-wider text-muted uppercase md:grid">
        <span>Producto</span><span className="w-[13.5rem] text-center">Quedan en el salón</span><span className="text-center">Consumo</span>
      </div>
      <div className="divide-y divide-line">
        {byCategory(products).map(([cat, items]) => (
          <div key={cat}>
            <div className="bg-cream/60 px-5 py-2 text-xs font-semibold tracking-wider text-muted uppercase">{cat}</div>
            {items.map((p) => {
              const { c, consumed } = row(p);
              return (
                <div key={p.id} className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 px-5 py-3 md:grid-cols-[1fr_auto_7rem]">
                  <div className="col-span-2 md:col-span-1">
                    <div className="text-lg font-medium">{p.name}</div>
                    <div className="text-sm text-muted">Debería haber {fQty(p.stockSalon)} {p.unit}</div>
                  </div>
                  <QtyInput big label={`${p.name}, cuántos quedan`} placeholder="?" value={counted[p.id] ?? ""} invalid={tried && c == null}
                    onChange={(x) => setCounted((q) => ({ ...q, [p.id]: x }))} disabled={disabled} />
                  <div className="text-right md:text-center">
                    <span className="mr-2 text-sm text-muted md:hidden">Consumo</span>
                    <span className={cx("font-serif text-2xl font-semibold tabular-nums", consumed != null && consumed < 0 && "text-warn")}>{consumed == null ? "–" : fQty(consumed)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
        <div className="text-muted">
          {pending.length ? <>Faltan contar <b className="text-ink">{pending.length}</b> de {products.length} productos.</> : <span className="text-ok">Todo contado.</span>}
          {totalCost != null && <> · Consumo estimado <b className="text-ink">{fMoney(totalCost)}</b></>}
        </div>
        <button className="btn-gold min-h-14 px-6 text-base" onClick={submit} disabled={busy || disabled}>
          {busy ? <Spinner /> : <ClipboardList className="size-5" />} Guardar conteo final
        </button>
      </div>
    </section>
  );
}

function CloseSummary({ s, eventId, reload, mode, disabled, askRestock, onAsked }: {
  s: EventStockState; eventId: string; reload: () => Promise<unknown>; mode: "admin" | "kiosk"; disabled: boolean; askRestock: boolean; onAsked: () => void;
}) {
  const c = s.close!;
  const [restocking, setRestocking] = useState(false);
  const lines = c.lines.filter((l) => l.consumed !== 0);
  const short = s.products.filter((p) => missingInSalon(p) > 0);
  const anyRancho = short.some((p) => p.stockRancho > 0);
  return (
    <div className="grid gap-4">
      <Modal open={askRestock && short.length > 0 && anyRancho} onClose={onAsked} title="¿Reponés el salón ahora?"
        footer={<><button className="btn-ghost min-h-12" onClick={onAsked}>Más tarde</button><button className="btn-gold min-h-12" onClick={() => { setRestocking(true); onAsked(); }}><ArrowRightLeft className="size-4" /> Sí, reponer ahora</button></>}>
        <p className="text-ink/80">El conteo final quedó guardado. Quedaron <b>{short.length}</b> producto{short.length === 1 ? "" : "s"} por debajo del objetivo del salón. Podés pasarlos ahora desde el Rancho o hacerlo más tarde desde esta misma pantalla.</p>
      </Modal>
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start gap-4 border-b border-line p-5">
          <CheckCircle2 className="size-9 shrink-0 text-ok" />
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-semibold">Consumo del evento</h2>
            <p className="text-muted">Conteo final cargado por {c.actor} el {fDateTime(c.createdAt)}.</p>
          </div>
          {c.total != null && (
            <div className="rounded-xl bg-gold-soft px-4 py-2 text-right">
              <div className="font-serif text-3xl font-semibold">{fMoney(c.total)}</div>
              <div className="text-xs text-muted">Gasto en bebidas</div>
            </div>
          )}
        </div>
        {lines.length === 0 ? (
          <p className="p-5 text-muted">No hubo consumo: el salón quedó igual que antes del evento.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr><th>Producto</th><th className="text-right">Había</th><th className="text-right">Quedaron</th><th className="text-right">Consumo</th>{s.canSeeCosts && <th className="text-right">Costo</th>}</tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.productId}>
                    <td className="font-medium">{l.name}</td>
                    <td className="text-right tabular-nums">{fQty(l.expected)}</td>
                    <td className="text-right tabular-nums">{fQty(l.counted)}</td>
                    <td className={cx("text-right font-semibold tabular-nums", l.consumed < 0 && "text-warn")}>{fQty(l.consumed)} <span className="text-xs font-normal text-muted">{l.unit}</span></td>
                    {s.canSeeCosts && <td className="text-right tabular-nums">{fMoney(l.cost)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {short.length > 0 && (restocking ? (
        <TransferPanel s={s} eventId={eventId} reload={reload} disabled={disabled} onDone={() => setRestocking(false)}
          title="Reponer el salón desde el Rancho" subtitle="Esto es lo que falta para volver al objetivo. Revisá las cantidades que pasás y confirmá." />
      ) : (
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <AlertTriangle className="size-6 shrink-0 text-warn" />
          <p className="min-w-48 flex-1 text-sm text-ink/80">
            El salón está por debajo del objetivo en: {short.map((p) => `${p.name} (faltan ${fQty(missingInSalon(p))})`).join(", ")}.
            {!anyRancho && " No hay stock en el Rancho para reponer."}
          </p>
          {anyRancho && <button className="btn-gold min-h-12" onClick={() => setRestocking(true)} disabled={disabled}><ArrowRightLeft className="size-4" /> Reponer ahora</button>}
        </div>
      ))}
      <History title="Pases de este evento" ops={s.preps.filter((o) => o.type === "PREP" && o.createdAt > c.createdAt)} canVoid={s.canVoid} reload={reload} />
      {s.canVoid && (
        <div className="flex flex-wrap justify-end gap-2">
          {mode === "admin" && <Link href="/stock?tab=consumo" className="btn-outline btn-sm">Ver consumo de todos los eventos</Link>}
          <VoidButton opId={c.id} label="Anular conteo final para rehacerlo" reload={reload}
            question="Se va a anular el conteo final: el salón vuelve a como estaba antes del conteo. ¿Continuar?" />
        </div>
      )}
    </div>
  );
}


function VoidButton({ opId, label, question, reload }: { opId: string; label: string; question: string; reload: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn-danger btn-sm" disabled={busy} onClick={async () => {
      if (!confirmDialog(question)) return;
      setBusy(true);
      try {
        await api(`/api/stock/operations/${opId}/void`, { body: {} });
        toast("ok", "Operación anulada.");
        await reload();
      } catch (e) {
        toast("error", (e as Error).message);
      } finally {
        setBusy(false);
      }
    }}>
      {busy ? <Spinner className="size-4" /> : <Undo2 className="size-4" />} {label}
    </button>
  );
}

function History({ title, ops, canVoid, reload }: { title: string; ops: EventStockState["preps"]; canVoid: boolean; reload: () => Promise<unknown> }) {
  if (!ops.length) return null;
  return (
    <section className="card p-5">
      <h3 className="mb-3 flex items-center gap-2 text-xl font-semibold"><RotateCcw className="size-4 text-gold" /> {title}</h3>
      <ul className="grid gap-3">
        {ops.map((o) => (
          <li key={o.id} className={cx("rounded-xl border border-line p-3", o.voidedAt && "opacity-60")}>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{fDateTime(o.createdAt)}</span>
              <span className="text-muted">· {o.actor}</span>
              {o.voidedAt && <span className="badge bg-bad-soft text-bad">Anulado por {o.voidedBy}</span>}
              {canVoid && !o.voidedAt && (
                <span className="ml-auto"><VoidButton opId={o.id} label="Anular" reload={reload} question={o.type === "ADJUST" ? "Se va a anular este conteo: el salón vuelve a las cantidades anteriores. ¿Continuar?" : "Se va a anular este pase: las cantidades vuelven del Salón al Rancho. ¿Continuar?"} /></span>
              )}
            </div>
            <div className="mt-1 text-sm text-ink/80">
              <span className="font-medium">{o.type === "ADJUST" ? "Conteo del salón: " : "Pase al salón: "}</span>
              {o.type === "ADJUST"
                ? o.movements.map((m) => `${m.productName} ${fQty(m.counted)} (${m.delta > 0 ? "+" : ""}${fQty(m.delta)})`).join(" · ")
                : o.movements.filter((m) => m.warehouse === "SALON").map((m) => `${m.productName}: ${fQty(m.delta)}`).join(" · ")}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
