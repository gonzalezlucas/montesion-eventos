"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TimeSelect } from "@/components/TimeSelect";
import { api, fLong } from "@/lib/client";
import { Modal, Field, useToast } from "./ui";

export type PendingEvent = { id: string; title: string; startsAt: string; guests: number; present: number };

export function PendingCompletion({ events }: { events: PendingEvent[] }) {
  const [queue, setQueue] = useState(events);
  const [mode, setMode] = useState<"ask" | "reschedule">("ask");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("21:00");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const e = queue[0];
  if (!e) return null;
  const pct = e.guests ? Math.round((e.present / e.guests) * 100) : 0;
  const next = () => {
    setQueue((q) => q.slice(1));
    setMode("ask");
    router.refresh();
  };
  const act = async (body: Record<string, unknown>, msg: string) => {
    setBusy(true);
    try {
      await api(`/api/events/${e.id}/status`, { body });
      toast("ok", msg);
      next();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open title="Confirmación de evento" onClose={() => act({ action: "remind", hours: 4 }, "Te lo recordamos más tarde.")}>
      {mode === "ask" ? (
        <>
          <p className="text-[17px]">
            ¿Se realizó el evento <strong>{e.title}</strong>?
          </p>
          <p className="mt-1 text-sm text-muted">Fecha programada: {fLong(e.startsAt)}.</p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              ["Invitados registrados", e.guests],
              ["Asistencias registradas", e.present],
              ["Porcentaje de asistencia", `${pct}%`],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-cream px-2 py-3">
                <div className="font-serif text-2xl font-semibold">{v}</div>
                <div className="text-xs text-muted">{l}</div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-2">
            <button className="btn-primary" disabled={busy} onClick={() => act({ action: "done" }, "Evento marcado como realizado y archivado.")}>
              Sí, marcar como realizado
            </button>
            <button className="btn-outline" disabled={busy} onClick={() => setMode("reschedule")}>
              El evento fue reprogramado
            </button>
            <button className="btn-outline" disabled={busy} onClick={() => act({ action: "cancel" }, "Evento marcado como cancelado.")}>
              El evento fue cancelado
            </button>
            <button className="btn-ghost" disabled={busy} onClick={() => act({ action: "remind", hours: 24 }, "Te lo recordamos mañana.")}>
              Recordarme más tarde
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            act({ action: "reschedule", date, startTime: time }, "Evento reprogramado.");
          }}
          className="grid gap-4"
        >
          <p>Indicá la nueva fecha de <strong>{e.title}</strong>.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nueva fecha">
              <input className="input" type="date" required value={date} onChange={(x) => setDate(x.target.value)} />
            </Field>
            <Field label="Horario de inicio">
              <TimeSelect required value={time} onChange={setTime} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setMode("ask")}>Volver</button>
            <button className="btn-primary" disabled={busy}>Guardar nueva fecha</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
