"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, FileText, Pencil, Plus, Search, X, Salad } from "lucide-react";
import { api, norm } from "@/lib/client";
import { DIETS, DIET_KEYS, dietText } from "@/lib/labels";
import { Modal, Spinner, useToast } from "@/components/ui";
import { DietFields, type DietValue } from "@/components/DietFields";
import type { EventVM, GuestVM } from "./types";

export function DietsTab({ event, onChange }: { event: EventVM; onChange: () => void }) {
  const toast = useToast();
  const [guests, setGuests] = useState<GuestVM[] | null>(null);
  const [edit, setEdit] = useState<{ id: string | null; v: DietValue } | null>(null);
  const [q, setQ] = useState("");
  const load = useCallback(() => api<GuestVM[]>(`/api/events/${event.id}/guests`).then(setGuests).catch((e) => toast("error", e.message)), [event.id, toast]);
  useEffect(() => { load(); }, [load]);

  const tableLabel = (g: GuestVM) => (g.tableNumber == null ? (event.hasTables ? "Sin mesa" : "—") : g.tableName || `Mesa ${g.tableNumber}`);
  const list = useMemo(
    () => (guests ?? []).filter((g) => g.dietTypes.length).sort((a, b) => (a.tableNumber ?? 1e9) - (b.tableNumber ?? 1e9) || a.lastName.localeCompare(b.lastName, "es")),
    [guests],
  );
  const pick = (guests ?? []).filter((g) => !g.dietTypes.length && (!q || norm(`${g.lastName} ${g.firstName} ${g.firstName}`).includes(norm(q))));

  const save = async (id: string, v: DietValue) => {
    try {
      await api(`/api/events/${event.id}/guests/${id}`, { method: "PATCH", body: v });
      setEdit(null);
      await load();
      onChange();
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };

  if (!guests) return <div className="flex justify-center py-16"><Spinner className="size-7 text-gold" /></div>;
  const answer = event.hasSpecialDiets == null ? "Sin responder" : event.hasSpecialDiets ? "Sí" : "No";

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
      <section className="card h-fit p-5">
        <h2 className="mb-3 flex items-center gap-2 text-2xl font-semibold"><Salad className="size-5 text-gold" /> Resumen</h2>
        <div className="flex justify-between border-b border-line/60 py-2.5"><span className="text-muted">Respuesta del cliente</span><span className={event.hasSpecialDiets == null ? "text-warn" : ""}>{answer}</span></div>
        <div className="flex justify-between border-b border-line/60 py-2.5"><span className="text-muted">Invitados</span><span className="font-serif text-xl font-semibold">{list.length}</span></div>
        {DIET_KEYS.map((k) => {
          const n = list.filter((g) => g.dietTypes.includes(k)).length;
          return n ? <div key={k} className="flex justify-between border-b border-line/60 py-2.5 last:border-0"><span>{DIETS[k]}</span><span className="font-serif text-xl font-semibold">{n}</span></div> : null;
        })}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <a className="btn-outline btn-sm" href={`/api/events/${event.id}/export?kind=diets&format=xlsx`}><FileSpreadsheet className="size-4 text-ok" /> Excel</a>
          <a className="btn-outline btn-sm" href={`/api/events/${event.id}/export?kind=diets&format=pdf`}><FileText className="size-4 text-bad" /> PDF</a>
        </div>
      </section>
      <section className="card">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
          <h2 className="mr-auto text-2xl font-semibold">Alimentación especial</h2>
          <button className="btn-primary btn-sm" disabled={!guests.length} onClick={() => { setQ(""); setEdit({ id: null, v: { dietTypes: [], dietNotes: "" } }); }}><Plus className="size-4" /> Agregar</button>
        </div>
        {list.length === 0 ? (
          <p className="px-5 py-10 text-center text-muted">{event.hasSpecialDiets === false ? "El cliente indicó que no hay invitados con alimentación especial." : "No hay invitados con alimentación especial cargados."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-sm text-muted"><tr className="border-b border-line">
                <th className="px-5 py-2 font-medium">Invitado</th>
                {event.hasTables && <th className="px-3 py-2 font-medium">Mesa</th>}
                <th className="px-3 py-2 font-medium">Alimentación</th>
                <th className="px-3 py-2" />
              </tr></thead>
              <tbody className="divide-y divide-line/60">
                {list.map((g) => (
                  <tr key={g.id}>
                    <td className="px-5 py-2.5"><strong className="font-semibold">{g.lastName}</strong>, {g.firstName}</td>
                    {event.hasTables && <td className="px-3 py-2.5 whitespace-nowrap">{tableLabel(g)}</td>}
                    <td className="px-3 py-2.5 text-ok">{dietText(g.dietTypes, g.dietNotes)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button className="btn-ghost btn-sm" aria-label="Editar" onClick={() => setEdit({ id: g.id, v: { dietTypes: g.dietTypes, dietNotes: g.dietNotes ?? "" } })}><Pencil className="size-4" /></button>
                      <button className="btn-ghost btn-sm text-bad" aria-label="Quitar" onClick={() => save(g.id, { dietTypes: [], dietNotes: "" })}><X className="size-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Alimentación especial">
        {edit && (
          <form className="grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            if (!edit.id) return toast("error", "Elegí un invitado del listado.");
            if (!edit.v.dietTypes.length) return toast("error", "Marcá al menos un tipo de alimentación.");
            save(edit.id, edit.v);
          }}>
            {edit.id ? (
              <div className="rounded-xl bg-cream px-4 py-3">{(() => { const g = guests.find((x) => x.id === edit.id); return g ? <><strong className="font-semibold">{g.lastName}</strong>, {g.firstName}</> : null; })()}</div>
            ) : (
              <div className="grid gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                  <input className="input pl-9" autoFocus placeholder="Buscar invitado" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <p className="text-xs text-muted">{q ? `Coincidencias: ${pick.length}` : `${pick.length} invitados para elegir · escribí para filtrar`}</p>
                  <ul className="max-h-72 divide-y divide-line/60 overflow-y-auto rounded-xl border border-line">
                  {pick.length === 0 && <li className="px-4 py-3 text-sm text-muted">No hay invitados que coincidan.</li>}
                  {pick.map((g) => (
                    <li key={g.id}><button type="button" className="w-full px-4 py-2.5 text-left hover:bg-sand" onClick={() => setEdit({ ...edit, id: g.id })}>
                      <strong className="font-semibold">{g.lastName}</strong>, {g.firstName} <span className="text-sm text-muted">{event.hasTables ? `· ${tableLabel(g)}` : ""}</span>
                    </button></li>
                  ))}
                </ul>
              </div>
            )}
            <DietFields value={edit.v} onChange={(v) => setEdit({ ...edit, v })} />
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancelar</button><button className="btn-primary">Guardar</button></div>
          </form>
        )}
      </Modal>
    </div>
  );
}
