"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, CalendarClock, RotateCcw, Phone, Pencil } from "lucide-react";
import { TimeSelect } from "@/components/TimeSelect";
import { api, fDate, fDateTime } from "@/lib/client";
import { EVENT_TYPES, LIST_STATUS, type EventTypeKey } from "@/lib/labels";
import { Field, Modal, useToast, confirmDialog } from "@/components/ui";
import type { EventVM, Counts } from "./types";

export function InfoTab({ event, counts, onChange }: { event: EventVM; counts: Counts; onChange: () => void }) {
  const toast = useToast();
  const [resched, setResched] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState(event.startTime);
  const act = async (body: Record<string, unknown>, msg: string) => {
    try {
      await api(`/api/events/${event.id}/status`, { body });
      toast("ok", msg);
      setResched(false);
      onChange();
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };
  const roleLabel: Record<string, string> = { PARTNER_1: "Primera persona", PARTNER_2: "Segunda persona", HONOREE: "Persona homenajeada" };
  const rows: [string, React.ReactNode][] = [
    ["Tipo de evento", EVENT_TYPES[event.type as EventTypeKey]],
    ...event.people.map((p) => [roleLabel[p.role], `${p.firstName} ${p.lastName}`] as [string, string]),
    ...(event.companyName ? [["Empresa", event.companyName] as [string, string]] : []),
    ...(event.corporateName ? [["Nombre del evento", event.corporateName] as [string, string]] : []),
    ["Fecha", <span key="d" className="inline-block first-letter:uppercase">{event.dateLong}</span>],
    ["Horario", `${event.startTime} h${event.endTime ? ` a ${event.endTime} h` : ""}`],
    ["Contacto", event.contactName],
    ["Celular", <a key="p" className="inline-flex items-center gap-1 text-gold hover:underline" href={`tel:${event.contactPhone}`}><Phone className="size-3.5" />{event.contactPhone}</a>],
    ...event.extraContacts.map((c, i) => [`Contacto ${i + 2}`, <span key={`c${i}`}>{c.name} · <a className="inline-flex items-center gap-1 text-gold hover:underline" href={`tel:${c.phone}`}><Phone className="size-3.5" />{c.phone}</a></span>] as [string, React.ReactNode]),
    ["Invitados estimados", event.estimatedGuests ?? "—"],
    ["Invitados cargados", <a key="g" className="text-gold hover:underline" href={`/eventos/${event.id}?tab=invitados`}>{counts.guests}</a>],
    ["Alimentación especial", event.hasSpecialDiets == null ? <span key="a" className="text-warn">Sin responder</span> : event.hasSpecialDiets ? <a key="a" className="text-gold hover:underline" href={`/eventos/${event.id}?tab=alimentacion`}>Sí · ver detalle</a> : "No"],
    ["Modalidad", event.hasTables ? `Con mesas asignadas${event.tableCapacity ? ` · hasta ${event.tableCapacity} por mesa` : ""}` : "Modalidad libre (sin mesas)"],
    ["Creado", `${fDate(event.createdAt)}${event.createdBy ? ` por ${event.createdBy}` : ""}`],
    ...(event.completedAt ? [["Marcado como realizado", fDateTime(event.completedAt)] as [string, string]] : []),
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <section className="card p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-2xl font-semibold">Información general</h2>
          <Link href={`/eventos/${event.id}/editar`} className="btn-outline btn-sm"><Pencil className="size-4" /> Editar datos</Link>
        </div>
        <dl className="grid gap-x-6 sm:grid-cols-[200px_1fr]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="border-b border-line/60 py-2.5 text-sm text-muted">{k}</dt>
              <dd className="border-b border-line/60 py-2.5">{v}</dd>
            </div>
          ))}
        </dl>
        {event.internalNotes && (
          <div className="mt-4 rounded-xl bg-cream p-4">
            <div className="mb-1 text-sm font-medium text-muted">Observaciones internas</div>
            <p className="whitespace-pre-wrap">{event.internalNotes}</p>
          </div>
        )}
      </section>
      <section className="grid h-fit gap-4">
        <div className="card p-5">
          <h3 className="mb-3 text-xl font-semibold">Estado del evento</h3>
          <div className="grid gap-2">
            {event.status === "SCHEDULED" && (
              <>
                <button className="btn-outline justify-start" onClick={() => confirmDialog(`¿Confirmás que «${event.title}» se realizó?`) && act({ action: "done" }, "Evento marcado como realizado.")}>
                  <CheckCircle2 className="size-4 text-ok" /> Marcar como realizado
                </button>
                <button className="btn-outline justify-start" onClick={() => setResched(true)}>
                  <CalendarClock className="size-4 text-gold" /> Reprogramar
                </button>
                <button className="btn-outline justify-start" onClick={() => confirmDialog("¿Marcar el evento como cancelado?") && act({ action: "cancel" }, "Evento cancelado.")}>
                  <XCircle className="size-4 text-bad" /> Cancelar evento
                </button>
              </>
            )}
            {event.status !== "SCHEDULED" && (
              <button className="btn-outline justify-start" onClick={() => act({ action: "reopen" }, "El evento volvió a estado programado.")}>
                <RotateCcw className="size-4" /> Volver a «Programado»
              </button>
            )}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="mb-3 text-xl font-semibold">Estado del listado</h3>
          <select className="input" value={event.listStatus} onChange={(e) => act({ action: "listStatus", listStatus: e.target.value }, "Estado del listado actualizado.")}>
            {Object.entries(LIST_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <p className="mt-2 text-sm text-muted">{counts.guests} invitados cargados · {counts.vendors} proveedores.</p>
        </div>
      </section>
      <Modal open={resched} onClose={() => setResched(false)} title="Reprogramar evento">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); act({ action: "reschedule", date, startTime: time }, "Evento reprogramado."); }}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nueva fecha"><input className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Horario de inicio"><TimeSelect required value={time} onChange={setTime} /></Field>
          </div>
          <div className="flex justify-end"><button className="btn-primary">Guardar</button></div>
        </form>
      </Modal>
    </div>
  );
}
