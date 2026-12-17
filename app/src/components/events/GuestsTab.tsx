"use client";

import { DietBadge } from "@/components/DietFields";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, Pencil, Trash2, ListPlus, Users, CheckCircle2, Copy as Dup } from "lucide-react";
import { api, fTime, norm } from "@/lib/client";
import { SOURCES } from "@/lib/labels";
import { Empty, Field, Modal, Spinner, useToast, confirmDialog, cx } from "@/components/ui";
import { BulkAdd } from "./BulkAdd";
import type { EventVM, GuestVM } from "./types";

export function GuestsTab({ event, onChange }: { event: EventVM; onChange: () => void }) {
  const [guests, setGuests] = useState<GuestVM[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "dups" | "notable">("all");
  const [form, setForm] = useState({ lastName: "", firstName: "", tableNumber: "" });
  const [editing, setEditing] = useState<GuestVM | null>(null);
  const [bulk, setBulk] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const lastRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const T = event.hasTables;

  const load = useCallback(() => api<GuestVM[]>(`/api/events/${event.id}/guests`).then(setGuests).catch((e) => toast("error", e.message)), [event.id, toast]);
  useEffect(() => { load(); }, [load]);

  const dupKeys = useMemo(() => {
    const c = new Map<string, number>();
    for (const g of guests || []) c.set(norm(`${g.lastName} ${g.firstName}`), (c.get(norm(`${g.lastName} ${g.firstName}`)) || 0) + 1);
    return new Set([...c].filter(([, n]) => n > 1).map(([k]) => k));
  }, [guests]);

  const list = useMemo(() => {
    const nq = norm(q);
    return (guests || []).filter((g) => {
      if (nq && !norm(`${g.lastName} ${g.firstName} ${g.firstName} ${g.lastName}`).includes(nq)) return false;
      if (filter === "dups" && !dupKeys.has(norm(`${g.lastName} ${g.firstName}`))) return false;
      if (filter === "notable" && g.tableNumber != null) return false;
      return true;
    });
  }, [guests, q, filter, dupKeys]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/events/${event.id}/guests`, { body: { ...form, tableNumber: T && form.tableNumber ? Number(form.tableNumber) : null } });
      setForm((f) => ({ lastName: "", firstName: "", tableNumber: f.tableNumber }));
      lastRef.current?.focus();
      await load();
      onChange();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (ids: string[]) => {
    if (!confirmDialog(ids.length === 1 ? "¿Eliminar este invitado?" : `¿Eliminar ${ids.length} invitados?`)) return;
    try {
      await api(`/api/events/${event.id}/guests`, { method: "DELETE", body: { ids } });
      setSelected(new Set());
      toast("ok", "Invitados eliminados.");
      await load();
      onChange();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  };

  if (!guests) return <div className="card flex justify-center p-10"><Spinner /></div>;
  const withoutTable = guests.filter((g) => g.tableNumber == null).length;

  return (
    <div className="grid gap-4">
      <form onSubmit={add} className="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_120px_auto] sm:items-end">
        <Field label="Apellido"><input ref={lastRef} className="input" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></Field>
        <Field label="Nombre"><input className="input" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></Field>
        {T ? <Field label="Mesa"><input className="input" type="number" min={1} max={999} value={form.tableNumber} onChange={(e) => setForm({ ...form, tableNumber: e.target.value })} /></Field> : <div />}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={busy}><Plus className="size-4" /> Agregar</button>
          <button type="button" className="btn-outline" onClick={() => setBulk(true)} title="Carga múltiple"><ListPlus className="size-4" /><span className="sm:hidden lg:inline">Carga múltiple</span></button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder="Buscar invitado" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="all">Todos ({guests.length})</option>
          <option value="dups">Posibles duplicados ({guests.filter((g) => dupKeys.has(norm(`${g.lastName} ${g.firstName}`))).length})</option>
          {T && <option value="notable">Sin mesa ({withoutTable})</option>}
        </select>
        {selected.size > 0 && <button className="btn-danger btn-sm" onClick={() => remove([...selected])}><Trash2 className="size-4" /> Eliminar {selected.size}</button>}
      </div>

      <div className="card overflow-hidden">
        {list.length === 0 ? (
          <Empty icon={<Users className="size-10" />} title={guests.length ? "Sin resultados" : "Todavía no hay invitados"} text={guests.length ? "Probá con otra búsqueda." : "Agregalos acá, importá un archivo o pedile el listado al cliente por WhatsApp."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th className="w-10"><input type="checkbox" className="size-4 accent-[#a8834d]" checked={selected.size === list.length && list.length > 0} onChange={(e) => setSelected(e.target.checked ? new Set(list.map((g) => g.id)) : new Set())} aria-label="Seleccionar todos" /></th>
                  <th>Apellido</th><th>Nombre</th>{T && <th>Mesa</th>}<th className="hidden md:table-cell">Origen</th><th>Ingreso</th><th className="w-24"></th>
                </tr>
              </thead>
              <tbody>
                {list.map((g) => {
                  const dup = dupKeys.has(norm(`${g.lastName} ${g.firstName}`));
                  return (
                    <tr key={g.id} className={cx("hover:bg-cream", dup && "bg-warn-soft/40")}>
                      <td><input type="checkbox" className="size-4 accent-[#a8834d]" checked={selected.has(g.id)} onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(g.id); else s.delete(g.id); setSelected(s); }} aria-label={`Seleccionar ${g.lastName}`} /></td>
                      <td className="font-medium">{g.lastName}<DietBadge className="ml-1.5" types={g.dietTypes} notes={g.dietNotes} />{dup && <span title="Posible duplicado" className="ml-1.5 inline-flex align-middle text-warn"><Dup className="size-3.5" /></span>}</td>
                      <td>{g.firstName}</td>
                      {T && <td>{g.tableNumber != null ? g.tableName || `Mesa ${g.tableNumber}` : <span className="text-warn">Sin mesa</span>}</td>}
                      <td className="hidden text-sm text-muted md:table-cell">{SOURCES[g.source as keyof typeof SOURCES]}</td>
                      <td>{g.checkedInAt ? <span className="inline-flex items-center gap-1 text-sm text-ok"><CheckCircle2 className="size-4" />{fTime(g.checkedInAt)}</span> : <span className="text-sm text-muted">—</span>}</td>
                      <td className="text-right whitespace-nowrap">
                        <button className="btn-ghost btn-sm" onClick={() => setEditing(g)} aria-label="Editar"><Pencil className="size-4" /></button>
                        <button className="btn-ghost btn-sm text-bad" onClick={() => remove([g.id])} aria-label="Eliminar"><Trash2 className="size-4" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EditGuest guest={editing} hasTables={T} onClose={() => setEditing(null)} onSave={async (body) => {
        await api(`/api/events/${event.id}/guests/${editing!.id}`, { method: "PATCH", body });
        toast("ok", "Invitado actualizado.");
        setEditing(null);
        await load();
        onChange();
      }} />
      <BulkAdd open={bulk} onClose={() => setBulk(false)} hasTables={T} onSubmit={async (rows) => {
        try {
          const r = await api<{ created: number }>(`/api/events/${event.id}/guests/bulk`, { body: { guests: rows } });
          toast("ok", `Se agregaron ${r.created} invitados.`);
          await load();
          onChange();
        } catch (e) {
          toast("error", (e as Error).message);
          throw e;
        }
      }} />
    </div>
  );
}

export function EditGuest({ guest, hasTables, onClose, onSave }: { guest: GuestVM | null; hasTables: boolean; onClose: () => void; onSave: (b: Record<string, unknown>) => Promise<void> }) {
  const [v, setV] = useState({ lastName: "", firstName: "", tableNumber: "" });
  const [err, setErr] = useState("");
  useEffect(() => {
    if (guest) setV({ lastName: guest.lastName, firstName: guest.firstName, tableNumber: guest.tableNumber?.toString() ?? "" });
    setErr("");
  }, [guest]);
  return (
    <Modal open={!!guest} onClose={onClose} title="Editar invitado">
      <form className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await onSave({ lastName: v.lastName, firstName: v.firstName, ...(hasTables ? { tableNumber: v.tableNumber ? Number(v.tableNumber) : null } : {}) });
        } catch (x) {
          setErr((x as Error).message);
        }
      }}>
        <Field label="Apellido"><input className="input" required value={v.lastName} onChange={(e) => setV({ ...v, lastName: e.target.value })} /></Field>
        <Field label="Nombre"><input className="input" required value={v.firstName} onChange={(e) => setV({ ...v, firstName: e.target.value })} /></Field>
        {hasTables && <Field label="Mesa" hint="Dejá vacío para quitar la mesa."><input className="input" type="number" min={1} max={999} value={v.tableNumber} onChange={(e) => setV({ ...v, tableNumber: e.target.value })} /></Field>}
        {err && <p className="text-sm text-bad">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button><button className="btn-primary">Guardar</button></div>
      </form>
    </Modal>
  );
}
