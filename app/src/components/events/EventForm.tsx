"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RotateCcw, Plus, X } from "lucide-react";
import { api } from "@/lib/client";
import { EVENT_TYPES, buildTitle, type EventTypeKey } from "@/lib/labels";
import { Field, Spinner, cx } from "@/components/ui";
import { TimeSelect } from "@/components/TimeSelect";
import { PhoneInput } from "@/components/PhoneInput";

export type EventFormValues = {
  type: EventTypeKey;
  date: string;
  startTime: string;
  endTime: string;
  contactName: string;
  contactPhone: string;
  extraContacts: { name: string; phone: string }[];
  estimatedGuests: string;
  internalNotes: string;
  p1First: string; p1Last: string; p2First: string; p2Last: string; hFirst: string; hLast: string;
  companyName: string;
  corporateName: string;
  title: string;
  titleCustomized: boolean;
  hasTables: boolean;
  tableCount: string;
  tableCapacity: string;
  tableNames: string;
};

export const emptyEvent: EventFormValues = {
  type: "FIFTEEN", date: "", startTime: "21:00", endTime: "", contactName: "", contactPhone: "", extraContacts: [], estimatedGuests: "",
  internalNotes: "", p1First: "", p1Last: "", p2First: "", p2Last: "", hFirst: "", hLast: "", companyName: "",
  corporateName: "", title: "", titleCustomized: false, hasTables: true, tableCount: "", tableCapacity: "", tableNames: "",
};

export function EventForm({ initial, eventId }: { initial: Partial<EventFormValues>; eventId?: string }) {
  const [v, setV] = useState<EventFormValues>(() => ({ ...emptyEvent, ...initial }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sameDay, setSameDay] = useState<{ id: string; title: string; overlap: boolean; gapMinutes: number; when: string }[]>([]);
  const router = useRouter();
  const set = <K extends keyof EventFormValues>(k: K, val: EventFormValues[K]) => setV((x) => ({ ...x, [k]: val }));

  const people = useMemo(() => {
    if (v.type === "WEDDING")
      return [
        { role: "PARTNER_1", firstName: v.p1First.trim(), lastName: v.p1Last.trim() },
        { role: "PARTNER_2", firstName: v.p2First.trim(), lastName: v.p2Last.trim() },
      ];
    if (v.type === "FIFTEEN" || v.type === "BIRTHDAY") return [{ role: "HONOREE", firstName: v.hFirst.trim(), lastName: v.hLast.trim() }];
    return [];
  }, [v]);
  const autoTitle = buildTitle({ type: v.type, people, companyName: v.companyName, corporateName: v.corporateName });
  const title = v.titleCustomized ? v.title : autoTitle;

  useEffect(() => {
    if (!v.date || !v.startTime) return setSameDay([]);
    const ctrl = new AbortController();
    const qs = new URLSearchParams({ near: "1", date: v.date, startTime: v.startTime, endTime: v.endTime, ...(eventId ? { exclude: eventId } : {}) });
    api<typeof sameDay>(`/api/events?${qs}`, { signal: ctrl.signal })
      .then(setSameDay)
      .catch(() => {});
    return () => ctrl.abort();
  }, [v.date, v.startTime, v.endTime, eventId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      type: v.type, date: v.date, startTime: v.startTime, endTime: v.endTime,
      contactName: v.contactName, contactPhone: v.contactPhone,
      extraContacts: v.extraContacts.filter((c) => c.name.trim() || c.phone.trim()),
      estimatedGuests: v.estimatedGuests ? Number(v.estimatedGuests) : null,
      internalNotes: v.internalNotes, people, companyName: v.companyName, corporateName: v.corporateName,
      title, titleCustomized: v.titleCustomized, hasTables: v.hasTables,
      tableCount: v.hasTables && v.tableCount ? Number(v.tableCount) : null,
      tableCapacity: v.hasTables && v.tableCapacity ? Number(v.tableCapacity) : null,
      tableNames: v.hasTables ? v.tableNames.split("\n").map((s) => s.trim()) : [],
    };
    try {
      const r = await api<{ id: string }>(eventId ? `/api/events/${eventId}` : "/api/events", { method: eventId ? "PATCH" : "POST", body: payload });
      router.push(`/eventos/${r.id}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const section = "card p-5 sm:p-6";
  return (
    <form onSubmit={submit} className="grid gap-5">
      <section className={section}>
        <h2 className="mb-4 text-2xl font-semibold">Información general</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo de evento" className="sm:col-span-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(EVENT_TYPES) as EventTypeKey[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => set("type", t)}
                  className={cx("btn border text-[15px]", v.type === t ? "border-gold bg-gold-soft text-ink" : "border-line bg-surface text-ink/75 hover:border-gold-light")}
                >
                  {EVENT_TYPES[t]}
                </button>
              ))}
            </div>
          </Field>

          {v.type === "WEDDING" && (
            <>
              <Field label="Primera persona · Nombre"><input className="input" required value={v.p1First} onChange={(e) => set("p1First", e.target.value)} /></Field>
              <Field label="Primera persona · Apellido"><input className="input" required value={v.p1Last} onChange={(e) => set("p1Last", e.target.value)} /></Field>
              <Field label="Segunda persona · Nombre"><input className="input" required value={v.p2First} onChange={(e) => set("p2First", e.target.value)} /></Field>
              <Field label="Segunda persona · Apellido"><input className="input" required value={v.p2Last} onChange={(e) => set("p2Last", e.target.value)} /></Field>
            </>
          )}
          {(v.type === "FIFTEEN" || v.type === "BIRTHDAY") && (
            <>
              <Field label="Persona homenajeada · Nombre"><input className="input" required value={v.hFirst} onChange={(e) => set("hFirst", e.target.value)} /></Field>
              <Field label="Persona homenajeada · Apellido"><input className="input" required value={v.hLast} onChange={(e) => set("hLast", e.target.value)} /></Field>
            </>
          )}
          {v.type === "CORPORATE" && (
            <>
              <Field label="Nombre de la empresa"><input className="input" required value={v.companyName} onChange={(e) => set("companyName", e.target.value)} /></Field>
              <Field label="Nombre del evento"><input className="input" required value={v.corporateName} onChange={(e) => set("corporateName", e.target.value)} /></Field>
            </>
          )}

          <Field label="Título del evento" className="sm:col-span-2" hint={v.titleCustomized ? "Título personalizado." : "Se genera automáticamente; podés editarlo."}>
            <div className="flex gap-2">
              <input
                className="input"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setV((x) => ({ ...x, title: e.target.value, titleCustomized: true }))}
              />
              {v.titleCustomized && (
                <button type="button" className="btn-outline shrink-0" title="Volver al título automático" onClick={() => setV((x) => ({ ...x, titleCustomized: false, title: "" }))}>
                  <RotateCcw className="size-4" />
                </button>
              )}
            </div>
          </Field>

          <Field label="Fecha del evento"><input className="input" type="date" required value={v.date} onChange={(e) => set("date", e.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Horario de inicio"><TimeSelect required value={v.startTime} onChange={(x) => set("startTime", x)} /></Field>
            <Field label="Finalización (opcional)" hint={v.endTime && v.endTime <= v.startTime ? "Termina al día siguiente." : undefined}><TimeSelect optional value={v.endTime} onChange={(x) => set("endTime", x)} /></Field>
          </div>
          {sameDay.length > 0 && (
            <div className="flex gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn sm:col-span-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div className="grid gap-1">
                {sameDay.map((x) => (
                  <span key={x.id}>
                    {x.overlap ? "Se superpone con " : "Queda muy cerca de "}<strong>{x.title}</strong> ({x.when})
                    {!x.overlap && `: solo ${x.gapMinutes >= 60 ? `${Math.floor(x.gapMinutes / 60)} h${x.gapMinutes % 60 ? ` ${x.gapMinutes % 60} min` : ""}` : `${x.gapMinutes} min`} entre uno y otro`}.
                  </span>
                ))}
                <span className="text-xs">Podés guardarlo igual.</span>
              </div>
            </div>
          )}

          <Field label="Persona de contacto (nombre y apellido)"><input className="input" required value={v.contactName} onChange={(e) => set("contactName", e.target.value)} /></Field>
          <Field label="Celular con WhatsApp" hint="Característica sin 0 y número sin 15. Ej.: 291 412-3456">
            <PhoneInput required value={v.contactPhone} onChange={(x) => set("contactPhone", x)} />
          </Field>
          {v.extraContacts.map((c, i) => {
            const upd = (patch: Partial<typeof c>) => set("extraContacts", v.extraContacts.map((x, j) => (j === i ? { ...x, ...patch } : x)));
            return (
              <div key={i} className="grid gap-4 rounded-xl border border-line p-3 sm:col-span-2 sm:grid-cols-2">
                <Field label={`Contacto ${i + 2} · Nombre y apellido`}><input className="input" required value={c.name} onChange={(e) => upd({ name: e.target.value })} /></Field>
                <div className="flex items-end gap-2">
                  <Field label="Celular con WhatsApp" className="flex-1"><PhoneInput required value={c.phone} onChange={(x) => upd({ phone: x })} /></Field>
                  <button type="button" className="btn-ghost btn-sm mb-1.5 text-bad" aria-label="Quitar contacto" title="Quitar contacto"
                    onClick={() => set("extraContacts", v.extraContacts.filter((_, j) => j !== i))}><X className="size-4" /></button>
                </div>
              </div>
            );
          })}
          {v.extraContacts.length < 10 && (
            <div className="sm:col-span-2">
              <button type="button" className="btn-outline btn-sm" onClick={() => set("extraContacts", [...v.extraContacts, { name: "", phone: "" }])}>
                <Plus className="size-4" /> Agregar otro contacto
              </button>
            </div>
          )}
          <Field label="Cantidad estimada de invitados"><input className="input" type="number" min={0} max={5000} value={v.estimatedGuests} onChange={(e) => set("estimatedGuests", e.target.value)} /></Field>
          <Field label="Observaciones internas" className="sm:col-span-2">
            <textarea className="input min-h-24" value={v.internalNotes} onChange={(e) => set("internalNotes", e.target.value)} />
          </Field>
        </div>
      </section>

      <section className={section}>
        <h2 className="mb-1 text-2xl font-semibold">Configuración de mesas</h2>
        <p className="mb-4 text-sm text-muted">¿El evento contará con mesas asignadas?</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            [true, "Sí, con mesas asignadas"],
            [false, "No, modalidad libre"],
          ].map(([val, label]) => (
            <button
              type="button"
              key={String(val)}
              onClick={() => set("hasTables", val as boolean)}
              className={cx("btn justify-start border", v.hasTables === val ? "border-gold bg-gold-soft" : "border-line bg-surface text-ink/75")}
            >
              <span className={cx("size-4 rounded-full border-2", v.hasTables === val ? "border-gold bg-gold" : "border-line")} />
              {label as string}
            </button>
          ))}
        </div>
        {v.hasTables && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Cantidad de mesas (opcional)"><input className="input" type="number" min={1} max={300} value={v.tableCount} onChange={(e) => set("tableCount", e.target.value)} /></Field>
            <Field label="Máximo de personas por mesa (opcional)"><input className="input" type="number" min={1} max={100} value={v.tableCapacity} onChange={(e) => set("tableCapacity", e.target.value)} /></Field>
            <Field label="Nombres personalizados de mesas (opcional)" className="sm:col-span-2" hint="Uno por línea, en orden: la primera línea corresponde a la mesa 1. Ej.: Mesa principal">
              <textarea className="input min-h-24" value={v.tableNames} onChange={(e) => set("tableNames", e.target.value)} />
            </Field>
          </div>
        )}
      </section>

      {error && <p className="rounded-xl bg-bad-soft px-4 py-3 text-bad">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={() => router.back()}>Cancelar</button>
        <button className="btn-primary min-w-40" disabled={busy}>{busy ? <Spinner /> : eventId ? "Guardar cambios" : "Crear evento"}</button>
      </div>
    </form>
  );
}
