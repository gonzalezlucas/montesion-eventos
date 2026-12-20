"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Receipt, Wine, Wallet, Users, CheckCircle2, Circle } from "lucide-react";
import { api } from "@/lib/client";
import { Empty, Field, Modal, Spinner, Stat, cx, useToast, confirmDialog } from "@/components/ui";
import { EXPENSE_CATEGORIES, DRINKS_LABEL, type EventExpensesState, type ExpenseVM } from "@/lib/expenses";
import { fMoney, fQty, parseQty, round2 } from "@/lib/stock";
import type { EventVM } from "./types";

type Form = { id?: string; category: string; detail: string; quantity: string; unitAmount: string; paid: boolean; notes: string };
const empty = (category = ""): Form => ({ category, detail: "", quantity: "1", unitAmount: "", paid: false, notes: "" });
const toInput = (n: number) => fQty(n).replace(/\./g, "");

export function ExpensesTab({ event }: { event: EventVM }) {
  const [s, setS] = useState<EventExpensesState | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const base = `/api/events/${event.id}/expenses`;
  const load = useCallback(() => api<EventExpensesState>(base).then(setS).catch((e) => toast("error", e.message)), [base, toast]);
  useEffect(() => { load(); }, [load]);

  const qty = parseQty(form?.quantity);
  const unit = parseQty(form?.unitAmount);
  const preview = qty != null && unit != null ? round2(qty * unit) : null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.category.trim()) return toast("error", "Elegí o escribí el rubro.");
    if (qty == null || qty <= 0) return toast("error", "Escribí una cantidad mayor a cero.");
    if (unit == null || unit < 0) return toast("error", "Escribí el importe.");
    setBusy(true);
    try {
      const body = { category: form.category, detail: form.detail, quantity: qty, unitAmount: unit, paid: form.paid, notes: form.notes };
      setS(await api<EventExpensesState>(form.id ? `${base}/${form.id}` : base, { method: form.id ? "PATCH" : "POST", body }));
      toast("ok", form.id ? "Gasto actualizado." : "Gasto cargado.");
      setForm(null);
    } catch (x) {
      toast("error", (x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const togglePaid = async (x: ExpenseVM) => {
    try {
      setS(await api<EventExpensesState>(`${base}/${x.id}`, { method: "PATCH", body: { paid: !x.paid } }));
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };
  const del = async (x: ExpenseVM) => {
    if (!confirmDialog(`¿Quitar el gasto de ${x.category}${x.detail ? ` (${x.detail})` : ""} por ${fMoney(x.amount)}?`)) return;
    try {
      setS(await api<EventExpensesState>(`${base}/${x.id}`, { method: "DELETE" }));
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };

  if (!s) return <div className="card flex justify-center p-10"><Spinner /></div>;

  const perGuestBase = s.present || s.guests;
  const breakdown = [...s.byCategory.map((c) => ({ label: c.category, amount: c.amount, note: `${c.count} ${c.count === 1 ? "ítem" : "ítems"}` }))];
  if (s.drinks) breakdown.push({ label: DRINKS_LABEL, amount: s.drinks.total, note: `${fQty(s.drinks.units)} unidades` });
  breakdown.sort((a, b) => b.amount - a.amount);
  const max = Math.max(1, ...breakdown.map((b) => b.amount));
  const suggestions = [...new Set([...s.knownCategories, ...EXPENSE_CATEGORIES])];
  const quick = EXPENSE_CATEGORIES.slice(0, 6);

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Personal y servicios" value={fMoney(s.servicesTotal)} icon={<Receipt className="size-5" />} />
        <Stat label={s.drinks ? "Bebida consumida" : "Bebida: falta el cierre"} value={s.drinks ? fMoney(s.drinks.total) : "—"} icon={<Wine className="size-5" />} tone={s.drinks ? "gold" : "warn"} />
        <Stat label="Costo total del evento" value={fMoney(s.total)} icon={<Wallet className="size-5" />} tone="ok" />
        <Stat
          label={s.present ? `Por invitado presente (${s.present})` : `Por invitado (${s.guests})`}
          value={perGuestBase ? fMoney(round2(s.total / perGuestBase)) : "—"}
          icon={<Users className="size-5" />}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">Cargar rápido:</span>
        {quick.map((c) => (
          <button key={c} className="btn-outline btn-sm" onClick={() => setForm(empty(c))}>{c}</button>
        ))}
        <button className="btn-primary ml-auto" onClick={() => setForm(empty())}><Plus className="size-4" /> Agregar gasto</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden">
          {s.items.length === 0 ? (
            <Empty icon={<Receipt className="size-10" />} title="Sin gastos cargados" text="Cargá lo que se paga por el evento: mozos, limpieza, DJ, seguridad y demás." />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr><th>Rubro</th><th>Detalle</th><th className="text-right">Cantidad</th><th className="text-right">Precio unit.</th><th className="text-right">Total</th><th>Pagado</th><th className="w-24"></th></tr>
                </thead>
                <tbody>
                  {s.items.map((x) => (
                    <tr key={x.id} className="hover:bg-cream">
                      <td><span className="badge bg-gold-soft text-gold">{x.category}</span></td>
                      <td>
                        {x.detail || <span className="text-muted">—</span>}
                        {x.notes && <div className="text-xs text-muted">{x.notes}</div>}
                      </td>
                      <td className="text-right tabular-nums">{fQty(x.quantity)}</td>
                      <td className="text-right tabular-nums">{fMoney(x.unitAmount)}</td>
                      <td className="text-right font-medium tabular-nums">{fMoney(x.amount)}</td>
                      <td>
                        <button onClick={() => togglePaid(x)} className={cx("inline-flex items-center gap-1 text-sm", x.paid ? "text-ok" : "text-muted hover:text-ink")} title={x.paid ? "Marcar como no pagado" : "Marcar como pagado"}>
                          {x.paid ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />} {x.paid ? "Pagado" : "Pendiente"}
                        </button>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button className="btn-ghost btn-sm" aria-label="Editar" onClick={() => setForm({ id: x.id, category: x.category, detail: x.detail ?? "", quantity: toInput(x.quantity), unitAmount: toInput(x.unitAmount), paid: x.paid, notes: x.notes ?? "" })}>
                            <Pencil className="size-4" />
                          </button>
                          <button className="btn-ghost btn-sm text-bad" aria-label="Quitar" onClick={() => del(x)}><Trash2 className="size-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-medium">
                    <td colSpan={4} className="text-right">Total personal y servicios</td>
                    <td className="text-right tabular-nums">{fMoney(s.servicesTotal)}</td>
                    <td colSpan={2} className="text-sm text-muted">{s.paidTotal < s.servicesTotal ? `Falta pagar ${fMoney(round2(s.servicesTotal - s.paidTotal))}` : "Todo pagado"}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        <section className="card p-5">
          <h2 className="mb-1 text-2xl font-semibold">En qué se fue</h2>
          <p className="mb-4 text-sm text-muted">Total del evento: {fMoney(s.total)}</p>
          {breakdown.length === 0 ? <p className="text-muted">Todavía no hay gastos.</p> : (
            <ul className="grid gap-3">
              {breakdown.map((b) => (
                <li key={b.label} title={`${b.label}: ${fMoney(b.amount)} · ${b.note}`}>
                  <div className="mb-1 flex justify-between gap-2 text-sm">
                    <span className="truncate">{b.label}</span>
                    <span className="font-medium tabular-nums">{fMoney(b.amount)} <span className="text-muted">· {s.total ? Math.round((b.amount / s.total) * 100) : 0}%</span></span>
                  </div>
                  <div className="h-2 rounded-full bg-sand"><div className="h-2 rounded-full bg-gold" style={{ width: `${Math.max(0, (b.amount / max) * 100)}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
          {!s.drinks && (
            <p className="mt-4 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
              La bebida se suma sola cuando se hace el cierre del Salón en la solapa{" "}
              <Link className="underline" href={`/eventos/${event.id}?tab=bebidas`}>Bebidas</Link>.
            </p>
          )}
        </section>
      </div>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Editar gasto" : "Agregar gasto"}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
            <button type="submit" form="expense-form" className="btn-primary" disabled={busy}>{busy ? <Spinner className="size-4" /> : null} Guardar</button>
          </>
        }
      >
        {form && (
          <form id="expense-form" onSubmit={save} className="grid gap-4">
            <Field label="Rubro" hint="Elegí uno de la lista o escribí uno nuevo.">
              <input className="input" list="expense-cats" value={form.category} autoFocus={!form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Mozos, Limpieza, DJ…" />
              <datalist id="expense-cats">{suggestions.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Detalle (opcional)">
              <input className="input" value={form.detail} autoFocus={!!form.category && !form.id} onChange={(e) => setForm({ ...form, detail: e.target.value })} placeholder="Ej.: nombre del proveedor, turno, horas" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Cantidad" hint="Personas, horas, servicios…">
                <input className="input tabular-nums" inputMode="decimal" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value.replace(/[^\d.,]/g, "") })} />
              </Field>
              <Field label="Precio unitario ($)">
                <input className="input tabular-nums" inputMode="decimal" value={form.unitAmount} onChange={(e) => setForm({ ...form, unitAmount: e.target.value.replace(/[^\d.,]/g, "") })} placeholder="0" />
              </Field>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-cream px-4 py-3">
              <span className="text-muted">Total</span>
              <span className="font-serif text-2xl font-semibold tabular-nums">{preview != null ? fMoney(preview) : "—"}</span>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="size-4 accent-[var(--color-gold)]" checked={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.checked })} /> Ya está pagado
            </label>
            <Field label="Nota (opcional)">
              <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </form>
        )}
      </Modal>
    </div>
  );
}
