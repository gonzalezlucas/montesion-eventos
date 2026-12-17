"use client";

import { DietBadge } from "@/components/DietFields";
import { useCallback, useEffect, useState } from "react";
import { Plus, Printer, FileSpreadsheet, CheckCircle2, AlertTriangle, Trash2, UserX } from "lucide-react";
import { api } from "@/lib/client";
import { Field, Modal, Spinner, useToast, confirmDialog, cx } from "@/components/ui";
import type { EventVM } from "./types";

type P = { id: string; firstName: string; lastName: string; checkedInAt: string | null; dietTypes: string[]; dietNotes: string | null };
type Tbl = { id: string; number: number; name: string | null; capacity: number | null; effectiveCapacity: number | null; guests: P[] };
type Data = { defaultCapacity: number | null; tables: Tbl[]; unassigned: P[] };

const label = (t: { number: number; name: string | null }) => t.name || `Mesa ${t.number}`;

export function TablesTab({ event, onChange }: { event: EventVM; onChange: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  const load = useCallback(() => api<Data>(`/api/events/${event.id}/tables`).then(setD).catch((e) => toast("error", e.message)), [event.id, toast]);
  useEffect(() => { load(); }, [load]);

  const move = async (guestId: string, tableNumber: number | null) => {
    try {
      await api(`/api/events/${event.id}/guests/${guestId}`, { method: "PATCH", body: { tableNumber } });
      await load();
      onChange();
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };

  if (!d) return <div className="card flex justify-center p-10"><Spinner /></div>;
  const over = d.tables.filter((t) => t.effectiveCapacity != null && t.guests.length > t.effectiveCapacity);
  const current = d.tables.find((t) => t.id === open) || null;
  const totalSeated = d.tables.reduce((a, t) => a + t.guests.length, 0);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-muted">{d.tables.length} mesas · {totalSeated} invitados ubicados · {d.unassigned.length} sin mesa</p>
        <button className="btn-outline btn-sm" onClick={() => setAdding(true)}><Plus className="size-4" /> Agregar mesa</button>
        <a className="btn-outline btn-sm" href={`/api/events/${event.id}/export?kind=tables&format=pdf`}><Printer className="size-4" /> Imprimir por mesa</a>
        <a className="btn-outline btn-sm" href={`/api/events/${event.id}/export?kind=tables&format=xlsx`}><FileSpreadsheet className="size-4" /> Excel</a>
      </div>
      {over.length > 0 && (
        <div className="flex gap-2 rounded-xl bg-bad-soft px-4 py-3 text-bad">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Mesas que exceden la capacidad configurada: {over.map(label).join(", ")}.
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {d.tables.map((t) => {
          const cap = t.effectiveCapacity;
          const n = t.guests.length;
          const present = t.guests.filter((g) => g.checkedInAt).length;
          const state = cap == null ? null : n > cap ? "over" : n === cap ? "full" : "free";
          return (
            <button key={t.id} onClick={() => setOpen(t.id)}
              className={cx("card p-4 text-left transition hover:border-gold-light hover:shadow-md", state === "over" && "border-bad/50 bg-bad-soft/40")}>
              <div className="font-serif text-xl font-semibold">{label(t)}</div>
              {t.name && <div className="text-xs text-muted">Mesa {t.number}</div>}
              <div className="mt-2 text-[15px]">{n}{cap ? ` / ${cap}` : ""} invitados</div>
              <div className={cx("text-sm", state === "over" ? "text-bad" : state === "full" ? "text-ok" : "text-muted")}>
                {state === "over" ? `Excede por ${n - cap!}` : state === "full" ? "Completa" : state === "free" ? `${cap! - n} lugares libres` : "Sin capacidad definida"}
              </div>
              {cap ? (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand">
                  <div className={cx("h-full rounded-full", state === "over" ? "bg-bad" : "bg-gold-light")} style={{ width: `${Math.min(100, (n / cap) * 100)}%` }} />
                </div>
              ) : null}
              {present > 0 && <div className="mt-2 flex items-center gap-1 text-xs text-ok"><CheckCircle2 className="size-3.5" /> {present} ingresaron</div>}
            </button>
          );
        })}
      </div>

      <section className="card">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <UserX className="size-4 text-warn" /><h3 className="text-xl font-semibold">Invitados sin mesa asignada ({d.unassigned.length})</h3>
        </div>
        {d.unassigned.length === 0 ? <p className="px-5 py-6 text-sm text-muted">Todos los invitados tienen mesa.</p> : (
          <ul className="divide-y divide-line/60">
            {d.unassigned.map((g) => (
              <li key={g.id} className="flex items-center gap-3 px-5 py-2">
                <span className="flex-1">{g.lastName}, {g.firstName} <DietBadge types={g.dietTypes} notes={g.dietNotes} /></span>
                <TableSelect tables={d.tables} value={null} onChange={(n) => move(g.id, n)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal open={!!current} onClose={() => setOpen(null)} title={current ? label(current) : ""} wide>
        {current && <TableDetail event={event} table={current} tables={d.tables} onMove={move} onSaved={async () => { await load(); onChange(); }} onDeleted={async () => { setOpen(null); await load(); onChange(); }} />}
      </Modal>
      <AddTable open={adding} onClose={() => setAdding(false)} next={(d.tables.at(-1)?.number ?? 0) + 1} eventId={event.id} onDone={async () => { setAdding(false); await load(); onChange(); }} />
    </div>
  );
}

function TableSelect({ tables, value, onChange }: { tables: Tbl[]; value: number | null; onChange: (n: number | null) => void }) {
  return (
    <select className="input min-h-9 w-auto py-1 text-sm" value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">Sin mesa</option>
      {tables.map((t) => <option key={t.id} value={t.number}>{label(t)}{t.name ? ` (${t.number})` : ""}</option>)}
    </select>
  );
}

function TableDetail({ event, table, tables, onMove, onSaved, onDeleted }: { event: EventVM; table: Tbl; tables: Tbl[]; onMove: (g: string, n: number | null) => Promise<void>; onSaved: () => Promise<void>; onDeleted: () => Promise<void> }) {
  const [v, setV] = useState({ number: String(table.number), name: table.name ?? "", capacity: table.capacity?.toString() ?? "" });
  const toast = useToast();
  useEffect(() => setV({ number: String(table.number), name: table.name ?? "", capacity: table.capacity?.toString() ?? "" }), [table]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api(`/api/events/${event.id}/tables/${table.id}`, { method: "PATCH", body: { number: Number(v.number), name: v.name || null, capacity: v.capacity ? Number(v.capacity) : null } });
      toast("ok", "Mesa actualizada.");
      await onSaved();
    } catch (x) {
      toast("error", (x as Error).message);
    }
  };
  const del = async () => {
    if (!confirmDialog(`¿Eliminar ${label(table)}? Sus invitados quedarán sin mesa.`)) return;
    try {
      await api(`/api/events/${event.id}/tables/${table.id}`, { method: "DELETE" });
      toast("ok", "Mesa eliminada.");
      await onDeleted();
    } catch (x) {
      toast("error", (x as Error).message);
    }
  };
  return (
    <div className="grid gap-5">
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-[100px_1fr_140px_auto] sm:items-end">
        <Field label="Número"><input className="input" type="number" min={1} max={999} required value={v.number} onChange={(e) => setV({ ...v, number: e.target.value })} /></Field>
        <Field label="Nombre (opcional)"><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={`Mesa ${table.number}`} /></Field>
        <Field label="Capacidad"><input className="input" type="number" min={1} max={100} value={v.capacity} placeholder={event.tableCapacity ? `${event.tableCapacity} (general)` : ""} onChange={(e) => setV({ ...v, capacity: e.target.value })} /></Field>
        <button className="btn-primary">Guardar</button>
      </form>
      <div>
        <h4 className="mb-2 font-medium">Personas asignadas ({table.guests.length}{table.effectiveCapacity ? ` / ${table.effectiveCapacity}` : ""})</h4>
        {table.guests.length === 0 ? <p className="text-sm text-muted">No hay invitados en esta mesa.</p> : (
          <ul className="divide-y divide-line/60 rounded-xl border border-line">
            {table.guests.map((g) => (
              <li key={g.id} className="flex items-center gap-3 px-3 py-2">
                <span className="flex-1">{g.lastName}, {g.firstName} <DietBadge types={g.dietTypes} notes={g.dietNotes} /></span>
                {g.checkedInAt ? <span className="badge bg-ok-soft text-ok">Ingresó</span> : <span className="badge bg-sand text-muted">Pendiente</span>}
                <TableSelect tables={tables} value={table.number} onChange={(n) => onMove(g.id, n)} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div><button className="btn-danger btn-sm" onClick={del}><Trash2 className="size-4" /> Eliminar mesa</button></div>
    </div>
  );
}

function AddTable({ open, onClose, next, eventId, onDone }: { open: boolean; onClose: () => void; next: number; eventId: string; onDone: () => Promise<void> }) {
  const [v, setV] = useState({ number: "", name: "", capacity: "" });
  const toast = useToast();
  useEffect(() => { if (open) setV({ number: String(next), name: "", capacity: "" }); }, [open, next]);
  return (
    <Modal open={open} onClose={onClose} title="Agregar mesa">
      <form className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(`/api/events/${eventId}/tables`, { body: { number: Number(v.number), name: v.name || null, capacity: v.capacity ? Number(v.capacity) : null } });
          toast("ok", "Mesa agregada.");
          await onDone();
        } catch (x) {
          toast("error", (x as Error).message);
        }
      }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Número"><input className="input" type="number" min={1} required value={v.number} onChange={(e) => setV({ ...v, number: e.target.value })} /></Field>
          <Field label="Capacidad (opcional)"><input className="input" type="number" min={1} value={v.capacity} onChange={(e) => setV({ ...v, capacity: e.target.value })} /></Field>
        </div>
        <Field label="Nombre (opcional)"><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <div className="flex justify-end"><button className="btn-primary">Agregar</button></div>
      </form>
    </Modal>
  );
}
