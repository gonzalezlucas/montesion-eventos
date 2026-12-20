"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Wine, Truck, BarChart3, History, Package, Plus, Pencil, Trash2, AlertTriangle, ClipboardEdit, ArrowRightLeft, Undo2, ChevronDown, ChevronRight, Camera,
} from "lucide-react";
import { api, fDate, fDateTime } from "@/lib/client";
import { InvoiceImport } from "./InvoiceImport";
import { Empty, Field, Modal, Spinner, Stat, useToast, cx, confirmDialog } from "@/components/ui";
import {
  CATEGORY_SUGGESTIONS, OP_LABEL, UNIT_SUGGESTIONS, WAREHOUSE_LABEL, fMoney, fQty, missingInSalon, needsPurchase, parseQty, round2,
  type ConsumptionLine, type OperationVM, type ProductVM,
} from "@/lib/stock";

const TABS = [
  ["stock", "Stock actual", Wine],
  ["ingreso", "Ingreso de mercadería", Truck],
  ["consumo", "Consumo por evento", BarChart3],
  ["movimientos", "Movimientos", History],
  ["productos", "Productos", Package],
] as const;
type Tab = (typeof TABS)[number][0];

const qtyStr = (n: number) => fQty(n).replace(/\./g, "");

export function StockAdmin({ tab }: { tab: string }) {
  const router = useRouter();
  const active = (TABS.find(([k]) => k === tab)?.[0] ?? "stock") as Tab;
  const [products, setProducts] = useState<ProductVM[] | null>(null);
  const toast = useToast();
  const load = useCallback(async () => {
    try {
      setProducts((await api<{ products: ProductVM[] }>("/api/stock?all=1")).products);
    } catch (e) {
      toast("error", (e as Error).message);
    }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  const go = (k: Tab) => router.replace(`/stock?tab=${k}`, { scroll: false });
  const activeProducts = useMemo(() => (products ?? []).filter((p) => p.active), [products]);

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-4xl font-semibold">Stock de bebidas</h1>
        <p className="text-muted">Dos depósitos: el <b>Salón</b>, que se completa antes de cada evento, y el <b>Rancho</b>, donde se descarga la mercadería.</p>
      </div>
      <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-xl bg-surface p-1 ring-1 ring-line">
          {TABS.map(([k, l, Icon]) => (
            <button key={k} onClick={() => go(k)} className={cx("flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm whitespace-nowrap", active === k ? "bg-ink text-cream" : "text-ink/70 hover:bg-sand")}>
              <Icon className="size-4" strokeWidth={1.7} /> {l}
            </button>
          ))}
        </div>
      </div>
      {!products ? (
        <div className="flex justify-center py-16"><Spinner className="size-8 text-gold" /></div>
      ) : active === "productos" ? (
        <ProductsTab products={products} setProducts={setProducts} />
      ) : !activeProducts.length && active !== "movimientos" && active !== "consumo" ? (
        <div className="card">
          <Empty icon={<Wine className="size-10" />} title="Todavía no hay productos" text="Empezá cargando las bebidas, con su costo, el objetivo del salón y lo que hay hoy en cada depósito."
            action={<button className="btn-gold" onClick={() => go("productos")}><Plus className="size-4" /> Cargar productos</button>} />
        </div>
      ) : active === "stock" ? (
        <StockTab products={activeProducts} reload={load} />
      ) : active === "ingreso" ? (
        <PurchaseTab products={activeProducts} reload={load} onDone={() => go("stock")} />
      ) : active === "consumo" ? (
        <ConsumptionTab />
      ) : (
        <MovementsTab reload={load} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function StockTab({ products, reload }: { products: ProductVM[]; reload: () => Promise<void> }) {
  const [adjust, setAdjust] = useState(false);
  const [transfer, setTransfer] = useState(false);
  const toBuy = products.filter(needsPurchase);
  const value = products.reduce((a, p) => a + (p.stockSalon + p.stockRancho) * (p.unitCost ?? 0), 0);
  const salonMissing = products.filter((p) => missingInSalon(p) > 0);
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Productos" value={products.length} icon={<Package className="size-5" />} />
        <Stat label="Valor en stock" value={fMoney(value)} icon={<Wine className="size-5" />} />
        <Stat label="Salón incompleto" value={salonMissing.length} icon={<ArrowRightLeft className="size-5" />} tone={salonMissing.length ? "warn" : "ok"} />
        <Stat label="Para comprar" value={toBuy.length} icon={<AlertTriangle className="size-5" />} tone={toBuy.length ? "warn" : "ok"} />
      </div>
      {toBuy.length > 0 && (
        <div className="card flex items-start gap-3 border-warn/30 bg-warn-soft/40 p-4">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warn" />
          <div>
            <div className="font-medium">Hay que comprar</div>
            <div className="text-sm text-ink/80">
              {toBuy.map((p) => `${p.name} (quedan ${fQty(p.stockRancho)}, mínimo ${fQty(p.ranchoMin)})`).join(" · ")}
            </div>
          </div>
        </div>
      )}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <h2 className="text-2xl font-semibold">Stock por depósito</h2>
          <div className="flex flex-wrap gap-2">
            <button className="btn-outline btn-sm" onClick={() => setTransfer(true)}><ArrowRightLeft className="size-4" /> Pase Rancho → Salón</button>
            <button className="btn-outline btn-sm" onClick={() => setAdjust(true)}><ClipboardEdit className="size-4" /> Ajustar inventario</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="text-right">Salón <span className="font-normal normal-case">(hay / objetivo)</span></th>
                <th className="text-right">Rancho <span className="font-normal normal-case">(hay / mínimo)</span></th>
                <th className="text-right">Total</th>
                <th className="text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const miss = missingInSalon(p);
                return (
                  <tr key={p.id}>
                    <td>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted">{[p.category, p.unit].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="text-right tabular-nums">
                      <span className="font-medium">{fQty(p.stockSalon)}</span> <span className="text-muted">/ {fQty(p.salonTarget)}</span>
                      <div className={cx("text-xs", miss > 0 ? "text-warn" : "text-ok")}>{miss > 0 ? `faltan ${fQty(miss)}` : "listo"}</div>
                    </td>
                    <td className="text-right tabular-nums">
                      <span className={cx("font-medium", needsPurchase(p) && "text-warn")}>{fQty(p.stockRancho)}</span>
                      {p.ranchoMin > 0 && <span className="text-muted"> / {fQty(p.ranchoMin)}</span>}
                      {needsPurchase(p) && <div className="text-xs text-warn">comprar</div>}
                    </td>
                    <td className="text-right font-medium tabular-nums">{fQty(round2(p.stockSalon + p.stockRancho))}</td>
                    <td className="text-right tabular-nums">{fMoney((p.stockSalon + p.stockRancho) * (p.unitCost ?? 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <AdjustModal open={adjust} onClose={() => setAdjust(false)} products={products} reload={reload} />
      <TransferModal open={transfer} onClose={() => setTransfer(false)} products={products} reload={reload} />
    </div>
  );
}

function AdjustModal({ open, onClose, products, reload }: { open: boolean; onClose: () => void; products: ProductVM[]; reload: () => Promise<void> }) {
  const toast = useToast();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setVals(Object.fromEntries(products.flatMap((p) => [[`${p.id}:SALON`, qtyStr(p.stockSalon)], [`${p.id}:RANCHO`, qtyStr(p.stockRancho)]])));
      setNotes("");
    }
  }, [open, products]);
  const save = async () => {
    const lines = products.flatMap((p) =>
      (["SALON", "RANCHO"] as const).flatMap((w) => {
        const v = parseQty(vals[`${p.id}:${w}`]);
        const cur = w === "SALON" ? p.stockSalon : p.stockRancho;
        return v != null && v !== cur ? [{ productId: p.id, warehouse: w, counted: v }] : [];
      }),
    );
    if (!lines.length) return toast("info", "No cambiaste ninguna cantidad.");
    setBusy(true);
    try {
      await api("/api/stock/operations", { body: { type: "ADJUST", notes, lines } });
      toast("ok", "Inventario ajustado.");
      await reload();
      onClose();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Ajustar inventario" wide
      footer={<><button className="btn-ghost" onClick={onClose}>Cancelar</button><button className="btn-gold" onClick={save} disabled={busy}>{busy && <Spinner />} Guardar ajuste</button></>}>
      <p className="mb-4 text-sm text-muted">Usalo después de un conteo físico, para corregir roturas o diferencias. Escribí lo que hay realmente en cada depósito; queda registrado como ajuste.</p>
      <table className="table-base">
        <thead><tr><th>Producto</th><th className="text-center">Salón</th><th className="text-center">Rancho</th></tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <td className="font-medium">{p.name} <span className="text-xs text-muted">({p.unit})</span></td>
              {(["SALON", "RANCHO"] as const).map((w) => (
                <td key={w} className="text-center">
                  <input className="input mx-auto min-h-9 w-24 text-center tabular-nums" inputMode="decimal" aria-label={`${p.name} en ${WAREHOUSE_LABEL[w]}`}
                    value={vals[`${p.id}:${w}`] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [`${p.id}:${w}`]: e.target.value.replace(/[^\d.,]/g, "") }))} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Field label="Motivo (opcional)" className="mt-4">
        <input className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Ej.: conteo mensual, 2 botellas rotas" />
      </Field>
    </Modal>
  );
}

function TransferModal({ open, onClose, products, reload }: { open: boolean; onClose: () => void; products: ProductVM[]; reload: () => Promise<void> }) {
  const toast = useToast();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setVals({}); }, [open]);
  const save = async () => {
    const lines = products.map((p) => ({ productId: p.id, quantity: parseQty(vals[p.id]) ?? 0 })).filter((l) => l.quantity > 0);
    if (!lines.length) return toast("info", "Cargá al menos una cantidad.");
    setBusy(true);
    try {
      await api("/api/stock/operations", { body: { type: "TRANSFER", lines } });
      toast("ok", "Pase registrado.");
      await reload();
      onClose();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Pase del Rancho al Salón" wide
      footer={<><button className="btn-ghost" onClick={onClose}>Cancelar</button><button className="btn-gold" onClick={save} disabled={busy}>{busy && <Spinner />} Registrar pase</button></>}>
      <p className="mb-4 text-sm text-muted">Para un pase fuera de un evento. Los pases antes y después de cada evento se hacen desde la solapa «Bebidas» del evento o desde la tablet.</p>
      <table className="table-base">
        <thead><tr><th>Producto</th><th className="text-right">Salón / objetivo</th><th className="text-right">Rancho</th><th className="text-center">Pasar</th></tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <td className="font-medium">{p.name}</td>
              <td className="text-right tabular-nums">{fQty(p.stockSalon)} <span className="text-muted">/ {fQty(p.salonTarget)}</span></td>
              <td className="text-right tabular-nums">{fQty(p.stockRancho)}</td>
              <td className="text-center">
                <input className={cx("input mx-auto min-h-9 w-24 text-center tabular-nums", (parseQty(vals[p.id]) ?? 0) > p.stockRancho && "border-bad")} inputMode="decimal"
                  aria-label={`Pasar ${p.name}`} placeholder={missingInSalon(p) ? qtyStr(Math.min(missingInSalon(p), p.stockRancho)) : ""}
                  value={vals[p.id] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [p.id]: e.target.value.replace(/[^\d.,]/g, "") }))} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

// ---------------------------------------------------------------------------

function PurchaseTab({ products, reload, onDone }: { products: ProductVM[]; reload: () => Promise<void>; onDone: () => void }) {
  const toast = useToast();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [cost, setCost] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [fromInvoice, setFromInvoice] = useState(false);
  const lines = products
    .map((p) => ({ p, q: parseQty(qty[p.id]) ?? 0, c: cost[p.id] !== undefined ? parseQty(cost[p.id]) : p.unitCost }))
    .filter((l) => l.q > 0);
  const total = lines.reduce((a, l) => a + l.q * (l.c ?? 0), 0);
  const save = async () => {
    if (!lines.length) return toast("info", "Cargá la cantidad de al menos un producto.");
    setBusy(true);
    try {
      await api("/api/stock/operations", { body: { type: "PURCHASE", notes, lines: lines.map((l) => ({ productId: l.p.id, quantity: l.q, unitCost: l.c })) } });
      toast("ok", "Ingreso registrado en el Rancho.");
      setQty({}); setCost({}); setNotes("");
      await reload();
      onDone();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (fromInvoice)
    return <InvoiceImport products={products} onCancel={() => setFromInvoice(false)} onDone={async () => { await reload(); onDone(); }} />;
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start gap-3 border-b border-line p-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-semibold">Ingreso de mercadería al Rancho</h2>
          <p className="text-muted">Cargá lo que llegó. Si cambió el precio, corregí el costo unitario: se actualiza en el producto y se usa para calcular el consumo de los próximos eventos.</p>
        </div>
        <button className="btn-gold" onClick={() => setFromInvoice(true)}><Camera className="size-4" /> Cargar desde la factura</button>
      </div>
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Producto</th><th className="text-right">En el Rancho</th><th className="text-center">Cantidad que llegó</th><th className="text-center">Costo unitario</th><th className="text-right">Subtotal</th></tr></thead>
          <tbody>
            {products.map((p) => {
              const q = parseQty(qty[p.id]) ?? 0;
              const c = cost[p.id] !== undefined ? parseQty(cost[p.id]) : p.unitCost;
              return (
                <tr key={p.id} className={cx(needsPurchase(p) && "bg-warn-soft/30")}>
                  <td><div className="font-medium">{p.name}</div><div className="text-xs text-muted">{p.unit}{needsPurchase(p) && " · por debajo del mínimo"}</div></td>
                  <td className="text-right tabular-nums">{fQty(p.stockRancho)}</td>
                  <td className="text-center">
                    <input className="input mx-auto min-h-9 w-24 text-center tabular-nums" inputMode="decimal" aria-label={`Cantidad de ${p.name}`} value={qty[p.id] ?? ""}
                      onChange={(e) => setQty((v) => ({ ...v, [p.id]: e.target.value.replace(/[^\d.,]/g, "") }))} />
                  </td>
                  <td className="text-center">
                    <input className="input mx-auto min-h-9 w-28 text-center tabular-nums" inputMode="decimal" aria-label={`Costo de ${p.name}`}
                      value={cost[p.id] ?? (p.unitCost ? qtyStr(p.unitCost) : "")} onChange={(e) => setCost((v) => ({ ...v, [p.id]: e.target.value.replace(/[^\d.,]/g, "") }))} />
                  </td>
                  <td className="text-right tabular-nums">{q ? fMoney(q * (c ?? 0)) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Proveedor / remito (opcional)">
          <input className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Ej.: Distribuidora Norte, remito 0001-2345" />
        </Field>
        <div className="flex items-center gap-4">
          <div className="text-right"><div className="text-xs text-muted">{lines.length} producto{lines.length === 1 ? "" : "s"}</div><div className="font-serif text-2xl font-semibold">{fMoney(total)}</div></div>
          <button className="btn-gold" onClick={save} disabled={busy}>{busy ? <Spinner /> : <Truck className="size-4" />} Registrar ingreso</button>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

type Report = {
  events: { operationId: string; event: { id: string; title: string; startsAt: string }; closedAt: string; actor: string; lines: ConsumptionLine[]; total: number }[];
  products: { name: string; unit: string; consumed: number; cost: number }[];
  total: number;
};

function monthKey(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit" }).format(d);
}
function shiftMonth(k: string, by: number) {
  const [y, m] = k.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 15));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
const monthLabel = (k: string) => {
  const [y, m] = k.split("-").map(Number);
  const s = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15)));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function ConsumptionTab() {
  const [mes, setMes] = useState(() => monthKey(new Date()));
  const [r, setR] = useState<Report | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();
  useEffect(() => {
    setR(null);
    api<Report>(`/api/stock/report?mes=${mes}`).then(setR).catch((e) => toast("error", (e as Error).message));
  }, [mes, toast]);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-outline btn-sm" onClick={() => setMes(shiftMonth(mes, -1))}>‹</button>
        <span className="min-w-44 text-center font-serif text-2xl font-semibold">{monthLabel(mes)}</span>
        <button className="btn-outline btn-sm" onClick={() => setMes(shiftMonth(mes, 1))}>›</button>
      </div>
      {!r ? (
        <div className="flex justify-center py-10"><Spinner className="size-7 text-gold" /></div>
      ) : !r.events.length ? (
        <div className="card"><Empty icon={<BarChart3 className="size-10" />} title="Sin cierres en este mes" text="El consumo aparece cuando se carga el conteo del salón al terminar cada evento." /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Eventos con cierre" value={r.events.length} icon={<BarChart3 className="size-5" />} />
            <Stat label="Gasto en bebidas del mes" value={fMoney(r.total)} icon={<Wine className="size-5" />} />
            <Stat label="Promedio por evento" value={fMoney(r.total / r.events.length)} icon={<Wine className="size-5" />} />
          </div>
          <section className="card overflow-hidden">
            <h2 className="border-b border-line p-4 text-2xl font-semibold">Por evento</h2>
            <ul className="divide-y divide-line">
              {r.events.map((e) => (
                <li key={e.operationId}>
                  <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cream" onClick={() => setOpen(open === e.operationId ? null : e.operationId)}>
                    {open === e.operationId ? <ChevronDown className="size-4 text-muted" /> : <ChevronRight className="size-4 text-muted" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.event.title}</span>
                      <span className="block text-sm text-muted">{fDate(e.event.startsAt)} · cierre de {e.actor}</span>
                    </span>
                    <span className="font-serif text-xl font-semibold tabular-nums">{fMoney(e.total)}</span>
                  </button>
                  {open === e.operationId && (
                    <div className="overflow-x-auto bg-cream/50 px-4 pb-4">
                      <table className="table-base">
                        <thead><tr><th>Producto</th><th className="text-right">Consumo</th><th className="text-right">Costo</th></tr></thead>
                        <tbody>
                          {e.lines.map((l) => (
                            <tr key={l.productId}><td>{l.name}</td><td className="text-right tabular-nums">{fQty(l.consumed)} {l.unit}</td><td className="text-right tabular-nums">{fMoney(l.cost)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                      <Link href={`/eventos/${e.event.id}?tab=bebidas`} className="mt-3 inline-block text-sm text-gold hover:underline">Abrir el evento</Link>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section className="card overflow-hidden">
            <h2 className="border-b border-line p-4 text-2xl font-semibold">Por producto en el mes</h2>
            <table className="table-base">
              <thead><tr><th>Producto</th><th className="text-right">Consumo</th><th className="text-right">Costo</th></tr></thead>
              <tbody>
                {r.products.map((p) => (
                  <tr key={p.name}><td className="font-medium">{p.name}</td><td className="text-right tabular-nums">{fQty(p.consumed)} {p.unit}</td><td className="text-right tabular-nums">{fMoney(p.cost)}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function MovementsTab({ reload }: { reload: () => Promise<void> }) {
  const [ops, setOps] = useState<OperationVM[] | null>(null);
  const [type, setType] = useState("");
  const toast = useToast();
  const load = useCallback(() => {
    api<{ operations: OperationVM[] }>(`/api/stock/operations?limit=200${type ? `&type=${type}` : ""}`).then((r) => setOps(r.operations)).catch((e) => toast("error", (e as Error).message));
  }, [type, toast]);
  useEffect(() => { load(); }, [load]);
  const voidOp = async (o: OperationVM) => {
    if (!confirmDialog(`Se va a anular «${o.label}» del ${fDateTime(o.createdAt)}. Las cantidades vuelven a como estaban. ¿Continuar?`)) return;
    try {
      await api(`/api/stock/operations/${o.id}/void`, { body: {} });
      toast("ok", "Operación anulada.");
      load();
      await reload();
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
        <h2 className="text-2xl font-semibold">Movimientos</h2>
        <select className="input max-w-64" value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo de movimiento">
          <option value="">Todos</option>
          {Object.entries(OP_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {!ops ? (
        <div className="flex justify-center py-10"><Spinner className="size-7 text-gold" /></div>
      ) : !ops.length ? (
        <Empty icon={<History className="size-10" />} title="Sin movimientos" />
      ) : (
        <ul className="divide-y divide-line">
          {ops.map((o) => (
            <li key={o.id} className={cx("px-4 py-3", o.voidedAt && "opacity-55")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{o.label}</span>
                {o.event && <Link href={`/eventos/${o.event.id}?tab=bebidas`} className="text-sm text-gold hover:underline">{o.event.title}</Link>}
                {o.voidedAt && <span className="badge bg-bad-soft text-bad">Anulado por {o.voidedBy}</span>}
                <span className="ml-auto text-sm"><b className="font-medium">{o.verb}: {o.actor}</b> <span className="text-muted">· {fDateTime(o.createdAt)}</span></span>
                {!o.voidedAt && <button className="btn-ghost btn-sm text-bad" onClick={() => voidOp(o)} title="Anular"><Undo2 className="size-4" /></button>}
              </div>
              {o.notes && o.notes !== o.label && <div className="text-sm text-muted italic">{o.notes}</div>}
              <div className="mt-1 text-sm text-ink/80">{describe(o)}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function describe(o: OperationVM) {
  const sign = (n: number) => (n > 0 ? `+${fQty(n)}` : fQty(n));
  switch (o.type) {
    case "PURCHASE":
      return o.movements.map((m) => `${m.productName} ${sign(m.delta)}`).join(" · ");
    case "PREP":
    case "TRANSFER":
      return o.movements.filter((m) => m.warehouse === "SALON").map((m) => `${m.productName}: ${fQty(m.delta)} del Rancho al Salón`).join(" · ");
    case "CLOSE": {
      const restock = new Map(o.movements.filter((m) => m.reason === "TRANSFER" && m.warehouse === "SALON").map((m) => [m.productId, m.delta]));
      return o.movements.filter((m) => m.reason === "CONSUMPTION").map((m) => {
        const r = restock.get(m.productId);
        return `${m.productName}: quedaron ${fQty(m.counted)}, consumo ${fQty(-m.delta)}${r ? `, repuso ${fQty(r)}` : ""}`;
      }).join(" · ") || "Sin consumo";
    }
    case "ADJUST":
      return o.movements.map((m) => o.event
        ? `${m.productName}: había ${fQty(round2((m.counted ?? 0) - m.delta))}, contó ${fQty(m.counted)} (${sign(m.delta)})`
        : `${m.productName} (${WAREHOUSE_LABEL[m.warehouse]}) ${sign(m.delta)} → ${fQty(m.counted)}`).join(" · ");
  }
}

// ---------------------------------------------------------------------------

type Draft = { id?: string; name: string; category: string; unit: string; unitCost: string; salonTarget: string; ranchoMin: string; initialSalon: string; initialRancho: string };
const emptyDraft: Draft = { name: "", category: "", unit: "botella", unitCost: "", salonTarget: "", ranchoMin: "", initialSalon: "", initialRancho: "" };

function ProductsTab({ products, setProducts }: { products: ProductVM[]; setProducts: (p: ProductVM[]) => void }) {
  const toast = useToast();
  const [d, setD] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (url: string, method: string, body?: unknown, msg?: string) => {
    setBusy(true);
    try {
      const r = await api<{ products: ProductVM[] }>(url, { method, body });
      setProducts(r.products);
      if (msg) toast("ok", msg);
      return true;
    } catch (e) {
      toast("error", (e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!d) return;
    const body = {
      name: d.name, category: d.category || null, unit: d.unit,
      unitCost: parseQty(d.unitCost) ?? 0, salonTarget: parseQty(d.salonTarget) ?? 0, ranchoMin: parseQty(d.ranchoMin) ?? 0,
      ...(d.id ? {} : { initialSalon: parseQty(d.initialSalon) ?? 0, initialRancho: parseQty(d.initialRancho) ?? 0 }),
    };
    if (await send(d.id ? `/api/stock/products/${d.id}` : "/api/stock/products", d.id ? "PATCH" : "POST", body, d.id ? "Producto actualizado." : "Producto agregado.")) setD(null);
  };
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => x && { ...x, [k]: e.target.value });
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
        <div>
          <h2 className="text-2xl font-semibold">Productos</h2>
          <p className="text-sm text-muted">El «objetivo del salón» es la cantidad con la que tiene que arrancar cada evento. Por debajo del «mínimo del rancho», avisa que hay que comprar.</p>
        </div>
        <button className="btn-gold" onClick={() => setD({ ...emptyDraft })}><Plus className="size-4" /> Agregar producto</button>
      </div>
      {!products.length ? (
        <Empty icon={<Package className="size-10" />} title="Sin productos" text="Agregá las bebidas que se usan en los eventos." />
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Producto</th><th>Unidad</th><th className="text-right">Costo</th><th className="text-right">Objetivo salón</th><th className="text-right">Mínimo rancho</th><th /></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className={cx(!p.active && "opacity-50")}>
                  <td><div className="font-medium">{p.name}</div><div className="text-xs text-muted">{p.category}{!p.active && " · inactivo"}</div></td>
                  <td>{p.unit}</td>
                  <td className="text-right tabular-nums">{fMoney(p.unitCost)}</td>
                  <td className="text-right tabular-nums">{fQty(p.salonTarget)}</td>
                  <td className="text-right tabular-nums">{p.ranchoMin ? fQty(p.ranchoMin) : "–"}</td>
                  <td className="text-right whitespace-nowrap">
                    <button className="btn-ghost btn-sm" title="Editar" onClick={() => setD({ id: p.id, name: p.name, category: p.category ?? "", unit: p.unit, unitCost: qtyStr(p.unitCost ?? 0), salonTarget: qtyStr(p.salonTarget), ranchoMin: qtyStr(p.ranchoMin), initialSalon: "", initialRancho: "" })}>
                      <Pencil className="size-4" />
                    </button>
                    <button className="btn-ghost btn-sm text-sm" disabled={busy} onClick={() => send(`/api/stock/products/${p.id}`, "PATCH", { active: !p.active }, p.active ? "Producto desactivado." : "Producto reactivado.")}>
                      {p.active ? "Desactivar" : "Reactivar"}
                    </button>
                    {p.stockSalon === 0 && p.stockRancho === 0 && (
                      <button className="btn-ghost btn-sm text-bad" title="Borrar" disabled={busy}
                        onClick={() => confirmDialog(`¿Borrar «${p.name}»?`) && send(`/api/stock/products/${p.id}`, "DELETE", undefined, "Producto borrado.")}>
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={Boolean(d)} onClose={() => setD(null)} title={d?.id ? "Editar producto" : "Nuevo producto"}
        footer={<><button className="btn-ghost" onClick={() => setD(null)}>Cancelar</button><button className="btn-gold" onClick={save} disabled={busy}>{busy && <Spinner />} Guardar</button></>}>
        {d && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" className="sm:col-span-2"><input className="input" value={d.name} onChange={set("name")} placeholder="Ej.: Coca-Cola 2,25 L" autoFocus /></Field>
            <Field label="Categoría">
              <input className="input" list="stock-categories" value={d.category} onChange={set("category")} placeholder="Gaseosas" />
              <datalist id="stock-categories">{CATEGORY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Unidad">
              <input className="input" list="stock-units" value={d.unit} onChange={set("unit")} />
              <datalist id="stock-units">{UNIT_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Costo por unidad ($)"><input className="input" inputMode="decimal" value={d.unitCost} onChange={set("unitCost")} placeholder="0" /></Field>
            <Field label="Objetivo del salón" hint="Con cuánto tiene que arrancar cada evento."><input className="input" inputMode="decimal" value={d.salonTarget} onChange={set("salonTarget")} placeholder="0" /></Field>
            <Field label="Mínimo en el rancho" hint="Por debajo de esto, avisa que hay que comprar. 0 = sin aviso." className="sm:col-span-2"><input className="input" inputMode="decimal" value={d.ranchoMin} onChange={set("ranchoMin")} placeholder="0" /></Field>
            {!d.id && (
              <>
                <Field label="Hay hoy en el salón"><input className="input" inputMode="decimal" value={d.initialSalon} onChange={set("initialSalon")} placeholder="0" /></Field>
                <Field label="Hay hoy en el rancho"><input className="input" inputMode="decimal" value={d.initialRancho} onChange={set("initialRancho")} placeholder="0" /></Field>
              </>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
