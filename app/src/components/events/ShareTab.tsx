"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, Copy, Eye, RefreshCw, Link2Off, Link2, Lock, Unlock, Send } from "lucide-react";
import { api, fDate, fDateTime, isoDateTz } from "@/lib/client";
import { LIST_STATUS } from "@/lib/labels";
import { Spinner, StatusBadge, useToast, confirmDialog } from "@/components/ui";
import type { EventVM } from "./types";

type State = {
  link: null | { id: string; active: boolean; expiresAt: string | null; createdAt: string; lastAccessAt: string | null; lastSentAt: string | null; expired: boolean };
  closedReason: string | null; eventEndsAt: string;
  url: string | null; phone: string; whatsappUrl: string | null; message: string | null;
  listStatus: keyof typeof LIST_STATUS;
  submissions: { id: string; createdAt: string; guestCount: number; vendorCount: number; isModification: boolean }[];
  expiryDays: number;
};

export function ShareTab({ event, onChange }: { event: EventVM; onChange: () => void }) {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState(0);
  const contacts = [{ name: event.contactName, phone: event.contactPhone }, ...event.extraContacts];
  const toast = useToast();
  const load = useCallback(() => api<State>(`/api/events/${event.id}/link`).then(setS).catch((e) => toast("error", e.message)), [event.id, toast]);
  useEffect(() => { load(); }, [load]);

  const act = async (action: string, extra: Record<string, unknown> = {}, msg?: string) => {
    setBusy(true);
    try {
      const r = await api<State>(`/api/events/${event.id}/link`, { body: { action, ...extra } });
      setS(r);
      if (msg) toast("ok", msg);
      onChange();
      return r;
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const request = async () => {
    // Abrimos la ventana antes del await para que el navegador no la bloquee.
    const win = window.open("about:blank", "_blank");
    const r = await act("request", { to });
    if (r?.whatsappUrl) {
      if (win) win.location.href = r.whatsappUrl;
      else window.location.href = r.whatsappUrl;
    } else {
      win?.close();
      if (r && !r.phone) toast("error", "El evento no tiene un celular válido cargado.");
    }
  };

  const copy = async () => {
    if (!s?.url) return;
    try {
      await navigator.clipboard.writeText(s.url);
      toast("ok", "Enlace copiado.");
    } catch {
      window.prompt("Copiá el enlace:", s.url);
    }
  };

  if (!s) return <div className="card flex justify-center p-10"><Spinner /></div>;
  const active = s.link?.active && !s.link.expired;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <section className="card p-5 sm:p-6">
        <h2 className="text-2xl font-semibold">Solicitar listado de invitados</h2>
        <p className="mt-1 text-muted">
          Se genera un enlace privado y exclusivo para este evento y se abre WhatsApp con el mensaje listo para enviar a {contacts[to]?.name} ({contacts[to]?.phone}).
        </p>
        {contacts.length > 1 && (
          <label className="mt-4 block max-w-md">
            <span className="label">Enviar a</span>
            <select className="input" value={to} onChange={(e) => setTo(Number(e.target.value))}>
              {contacts.map((c, i) => <option key={i} value={i}>{c.name} · {c.phone}</option>)}
            </select>
          </label>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn-gold min-h-12 px-5 text-base" disabled={busy || event.status !== "SCHEDULED"} onClick={request}>
            <MessageCircle className="size-5" /> {s.link?.lastSentAt ? "Reenviar solicitud" : "Solicitar listado de invitados"}
          </button>
        </div>
        {event.status !== "SCHEDULED" && <p className="mt-2 text-sm text-warn">El evento no está programado; el formulario no admite cambios.</p>}

        {s.url && (
          <div className="mt-6 rounded-xl border border-line bg-cream p-4">
            <div className="mb-1 flex items-center gap-2 text-sm text-muted">
              Enlace privado
              {active ? <span className="badge bg-ok-soft text-ok">Activo</span> : <span className="badge bg-bad-soft text-bad">{s.link?.expired ? (s.closedReason ? "Vencido: evento finalizado" : "Vencido") : "Desactivado"}</span>}
            </div>
            <div className="font-mono text-sm break-all">{s.url}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-outline btn-sm" onClick={copy}><Copy className="size-4" /> Copiar enlace</button>
              <a className="btn-outline btn-sm" href={s.url} target="_blank" rel="noreferrer"><Eye className="size-4" /> Visualizar formulario</a>
              {active ? (
                <button className="btn-outline btn-sm" disabled={busy} onClick={() => confirmDialog("El cliente ya no podrá ingresar con este enlace. ¿Desactivar?") && act("deactivate", {}, "Enlace desactivado.")}>
                  <Link2Off className="size-4" /> Desactivar enlace
                </button>
              ) : (
                !s.link?.expired && <button className="btn-outline btn-sm" disabled={busy} onClick={() => act("activate", {}, "Enlace reactivado.")}><Link2 className="size-4" /> Reactivar enlace</button>
              )}
              <button className="btn-outline btn-sm" disabled={busy} onClick={() => confirmDialog("Se generará un enlace nuevo y el anterior dejará de funcionar. ¿Continuar?") && act("regenerate", {}, "Se generó un enlace nuevo.")}>
                <RefreshCw className="size-4" /> Generar un enlace nuevo
              </button>
            </div>
            <div className="mt-3 grid gap-1 text-sm text-muted sm:grid-cols-2">
              <span>Creado: {fDateTime(s.link?.createdAt)}</span>
              <span>Último envío: {s.link?.lastSentAt ? fDateTime(s.link.lastSentAt) : "—"}</span>
              <span>Último acceso del cliente: {s.link?.lastAccessAt ? fDateTime(s.link.lastAccessAt) : "—"}</span>
              <span className="sm:col-span-2">Vence automáticamente al finalizar el evento: {fDateTime(s.eventEndsAt)}.</span>
              <label className="flex items-center gap-2">
                Vencer antes (opcional):
                <input type="date" className="input min-h-8 w-auto px-2 py-0 text-sm" value={s.link?.expiresAt ? isoDateTz(s.link.expiresAt) : ""}
                  onChange={(e) => act("expiry", { expiresAt: e.target.value || null }, "Vencimiento actualizado.")} />
              </label>
            </div>
          </div>
        )}
        {!s.url && (
          <button className="btn-outline mt-4" disabled={busy} onClick={() => act("create", {}, "Enlace generado.")}>
            <Link2 className="size-4" /> Generar enlace sin enviar
          </button>
        )}

        {s.message && (
          <details className="mt-5">
            <summary className="cursor-pointer text-sm text-gold">Ver mensaje de WhatsApp</summary>
            <pre className="mt-2 rounded-xl bg-cream p-4 font-sans text-sm whitespace-pre-wrap">{s.message}</pre>
          </details>
        )}
      </section>

      <section className="grid h-fit gap-4">
        <div className="card p-5">
          <h3 className="mb-2 text-xl font-semibold">Recepción de datos</h3>
          <StatusBadge value={s.listStatus} label={`Listado ${LIST_STATUS[s.listStatus].toLowerCase()}`} />
          <p className="mt-2 text-sm text-muted">
            {s.listStatus === "CLOSED" ? "El cliente puede ver su listado pero no modificarlo." : "El cliente puede cargar y modificar su listado con el enlace."}
          </p>
          <div className="mt-3">
            {s.listStatus === "CLOSED" ? (
              <button className="btn-outline w-full" disabled={busy} onClick={() => act("reopen", {}, "Formulario reabierto.")}><Unlock className="size-4" /> Reabrir formulario</button>
            ) : (
              <button className="btn-outline w-full" disabled={busy} onClick={() => confirmDialog("El cliente no podrá hacer más cambios. ¿Cerrar la recepción?") && act("close", {}, "Recepción de datos cerrada.")}>
                <Lock className="size-4" /> Cerrar recepción de datos
              </button>
            )}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="mb-2 flex items-center gap-2 text-xl font-semibold"><Send className="size-4 text-gold" /> Envíos del cliente</h3>
          {s.submissions.length === 0 ? (
            <p className="text-sm text-muted">El cliente todavía no finalizó su listado.</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {s.submissions.map((x) => (
                <li key={x.id} className="rounded-lg bg-cream px-3 py-2">
                  <div className="font-medium">{x.isModification ? "Listado actualizado" : "Listado recibido"} · {fDate(x.createdAt)}</div>
                  <div className="text-muted">{fDateTime(x.createdAt)} · {x.guestCount} invitados · {x.vendorCount} proveedores</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
