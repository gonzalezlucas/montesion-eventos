"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Briefcase, CheckCircle2, Phone } from "lucide-react";
import { api, fTime } from "@/lib/client";
import { Empty, Modal, Spinner, useToast, confirmDialog } from "@/components/ui";
import { VendorFields, emptyVendor, type VendorValues } from "./VendorForm";
import type { EventVM } from "./types";

type V = VendorValues & { id: string; checkedInAt: string | null; checkedInBy: string | null; phone: string | null; notes: string | null };

export function VendorsTab({ event, onChange }: { event: EventVM; onChange: () => void }) {
  const [list, setList] = useState<V[] | null>(null);
  const [edit, setEdit] = useState<{ id?: string; v: VendorValues } | null>(null);
  const toast = useToast();
  const load = useCallback(() => api<V[]>(`/api/events/${event.id}/vendors`).then(setList).catch((e) => toast("error", e.message)), [event.id, toast]);
  useEffect(() => { load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    try {
      await api(`/api/events/${event.id}/vendors${edit.id ? `/${edit.id}` : ""}`, { method: edit.id ? "PATCH" : "POST", body: edit.v });
      toast("ok", edit.id ? "Proveedor actualizado." : "Proveedor agregado.");
      setEdit(null);
      await load();
      onChange();
    } catch (x) {
      toast("error", (x as Error).message);
    }
  };
  const del = async (v: V) => {
    if (!confirmDialog(`¿Eliminar a ${v.lastName}, ${v.firstName}?`)) return;
    try {
      await api(`/api/events/${event.id}/vendors/${v.id}`, { method: "DELETE" });
      await load();
      onChange();
    } catch (x) {
      toast("error", (x as Error).message);
    }
  };

  if (!list) return <div className="card flex justify-center p-10"><Spinner /></div>;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-muted">Los proveedores no se cuentan como invitados y tienen su propio control de ingreso.</p>
        <button className="btn-primary" onClick={() => setEdit({ v: { ...emptyVendor } })}><Plus className="size-4" /> Agregar proveedor</button>
      </div>
      <div className="card overflow-hidden">
        {list.length === 0 ? <Empty icon={<Briefcase className="size-10" />} title="Sin proveedores" text="Fotógrafos, DJ, decoradores y demás personal externo." /> : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Apellido y nombre</th><th>Función</th><th>Celular</th><th className="hidden md:table-cell">Observaciones</th><th>Ingreso</th><th className="w-24"></th></tr></thead>
              <tbody>
                {list.map((v) => (
                  <tr key={v.id} className="hover:bg-cream">
                    <td className="font-medium">{v.lastName}, {v.firstName}</td>
                    <td><span className="badge bg-gold-soft text-gold">{v.role}</span></td>
                    <td>{v.phone ? <a className="inline-flex items-center gap-1 text-gold" href={`tel:${v.phone}`}><Phone className="size-3.5" />{v.phone}</a> : "—"}</td>
                    <td className="hidden text-sm text-muted md:table-cell">{v.notes}</td>
                    <td>{v.checkedInAt ? <span className="inline-flex items-center gap-1 text-sm text-ok"><CheckCircle2 className="size-4" />{fTime(v.checkedInAt)}</span> : "—"}</td>
                    <td className="text-right whitespace-nowrap">
                      <button className="btn-ghost btn-sm" onClick={() => setEdit({ id: v.id, v: { lastName: v.lastName, firstName: v.firstName, role: v.role, phone: v.phone ?? "", notes: v.notes ?? "" } })} aria-label="Editar"><Pencil className="size-4" /></button>
                      <button className="btn-ghost btn-sm text-bad" onClick={() => del(v)} aria-label="Eliminar"><Trash2 className="size-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Editar proveedor" : "Agregar proveedor"}>
        {edit && (
          <form onSubmit={save} className="grid gap-4">
            <VendorFields value={edit.v} onChange={(v) => setEdit({ ...edit, v })} />
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancelar</button><button className="btn-primary">Guardar</button></div>
          </form>
        )}
      </Modal>
    </div>
  );
}
