"use client";

import { useRef, useState } from "react";
import { Upload, RotateCcw } from "lucide-react";
import { api } from "@/lib/client";
import { Field, Spinner, useToast, confirmDialog } from "@/components/ui";

type S = { venueName: string; linkExpiryDays: number; upcomingDays: number; whatsappTemplate: string };

export function SettingsForm({ initial }: { initial: S }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [logoV, setLogoV] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setS(await api<S>("/api/settings", { method: "PUT", body: s }));
      toast("ok", "Configuración guardada.");
    } catch (x) {
      toast("error", (x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const upload = async (f: File) => {
    const fd = new FormData();
    fd.append("file", f);
    try {
      await api("/api/settings/logo", { form: fd });
      setLogoV(Date.now());
      toast("ok", "Logo actualizado.");
    } catch (x) {
      toast("error", (x as Error).message);
    }
  };
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <h1 className="text-4xl font-semibold">Configuración</h1>
      <section className="card p-5 sm:p-6">
        <h2 className="mb-3 text-2xl font-semibold">Logo</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="rounded-xl border border-line bg-cream p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/logo?v=${logoV}`} alt="Logo actual" className="logo-img h-16 w-auto" />
          </div>
          <div className="grid gap-2">
            <button className="btn-outline btn-sm" onClick={() => file.current?.click()}><Upload className="size-4" /> Subir logo (PNG)</button>
            <button className="btn-ghost btn-sm" onClick={async () => { if (confirmDialog("¿Volver al logo original?")) { await api("/api/settings/logo", { method: "DELETE" }); setLogoV(Date.now()); } }}><RotateCcw className="size-4" /> Restaurar original</button>
            <input ref={file} type="file" accept="image/png" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          </div>
        </div>
        <p className="mt-2 text-sm text-muted">Se muestra en el sistema, en el formulario de los clientes y en los informes imprimibles. Recomendado: PNG con fondo transparente, al menos 600 px de ancho.</p>
      </section>
      <form onSubmit={save} className="card grid gap-4 p-5 sm:p-6">
        <h2 className="text-2xl font-semibold">General</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vigencia de los enlaces para clientes (días)" hint="Nunca vencen antes de pasado el evento. Se puede cambiar por evento.">
            <input className="input" type="number" min={1} max={365} value={s.linkExpiryDays} onChange={(e) => setS({ ...s, linkExpiryDays: Number(e.target.value) })} />
          </Field>
          <Field label="Avisar eventos próximos con (días de anticipación)">
            <input className="input" type="number" min={1} max={60} value={s.upcomingDays} onChange={(e) => setS({ ...s, upcomingDays: Number(e.target.value) })} />
          </Field>
        </div>
        <Field label="Mensaje de WhatsApp para solicitar el listado" hint="Variables: {evento}, {fecha}, {contacto} y {enlace} (obligatoria). *texto* se ve en negrita en WhatsApp.">
          <textarea className="input min-h-72 font-mono text-sm" value={s.whatsappTemplate} onChange={(e) => setS({ ...s, whatsappTemplate: e.target.value })} />
        </Field>
        <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy ? <Spinner /> : "Guardar"}</button></div>
      </form>
    </div>
  );
}
