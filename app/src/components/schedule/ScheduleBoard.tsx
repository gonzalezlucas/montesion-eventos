"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Check, Pencil, Trash2, MessageCircle, FileText, ClipboardPaste, StickyNote, Clock, RotateCcw, CalendarClock } from "lucide-react";
import { api } from "@/lib/client";
import { Modal, Spinner, useToast, cx, confirmDialog } from "@/components/ui";
import { toWhatsAppNumber } from "@/lib/text";
import { itemDate, parseScheduleText, scheduleWhatsAppText, SCHEDULE_SUGGESTIONS, toMinutes, type ScheduleItemVM } from "@/lib/schedule";

export type ScheduleState = {
  serverTime: string;
  event: { id: string; title: string; startsAt: string; startTime: string; dateLabel: string; venue: string };
  items: ScheduleItemVM[];
};

type Draft = { id?: string; time: string; title: string; notes: string };

const POLL_MS = 5000;

export function ScheduleBoard({
  eventId, mode, canImport = false, contacts = [], disabled = false,
}: { eventId: string; mode: "admin" | "kiosk"; canImport?: boolean; contacts?: { name: string; phone: string }[]; disabled?: boolean }) {
  const [s, setS] = useState<ScheduleState | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const toast = useToast();
  const editing = useRef(false);
  useEffect(() => { editing.current = Boolean(draft) || importOpen; }, [draft, importOpen]);

  const load = useCallback(async () => {
    try {
      setS(await api<ScheduleState>(`/api/events/${eventId}/schedule`));
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast("error", (e as Error).message);
    }
  }, [eventId, toast]);

  useEffect(() => {
    load();
    // Se actualiza solo, así lo que cambia la administración o otra tablet aparece enseguida.
    const t = setInterval(() => !editing.current && document.visibilityState === "visible" && load(), POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => { clearInterval(t); clearInterval(clock); };
  }, [load]);

  const send = async (key: string, url: string, method: string, body?: unknown, okMsg?: string) => {
    setBusy(key);
    try {
      const r = await api<ScheduleState>(url, { method, body });
      setS(r);
      if (okMsg) toast("ok", okMsg);
      return true;
    } catch (e) {
      toast("error", (e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const save = async (d: Draft) => {
    const body = { time: d.time, title: d.title, notes: d.notes.trim() || null };
    const okDone = d.id
      ? await send("save", `/api/events/${eventId}/schedule/${d.id}`, "PATCH", body, "Cronograma actualizado.")
      : await send("save", `/api/events/${eventId}/schedule`, "POST", { action: "add", ...body }, "Momento agregado.");
    if (okDone) setDraft(null);
  };
  const remove = async (id: string) => {
    if (!confirmDialog("¿Quitar este momento del cronograma?")) return;
    if (await send("save", `/api/events/${eventId}/schedule/${id}`, "DELETE", undefined, "Momento quitado.")) setDraft(null);
  };
  const toggleDone = (it: ScheduleItemVM) => send(`done:${it.id}`, `/api/events/${eventId}/schedule/${it.id}`, "PATCH", { done: !it.done });

  // Momento en curso y próximo, sólo durante la noche del evento.
  const live = useMemo(() => {
    if (!s || !s.items.length) return { current: null as string | null, next: null as string | null, nextIn: 0 };
    const dates = s.items.map((it) => itemDate(it.time, s.event.startsAt, s.event.startTime).getTime());
    const first = dates[0], last = dates[dates.length - 1];
    if (now < first - 2 * 36e5 || now > last + 2 * 36e5) return { current: null, next: null, nextIn: 0 };
    let ci = -1;
    dates.forEach((d, i) => { if (d <= now) ci = i; });
    const ni = dates.findIndex((d) => d > now);
    return { current: ci >= 0 ? s.items[ci].id : null, next: ni >= 0 ? s.items[ni].id : null, nextIn: ni >= 0 ? Math.round((dates[ni] - now) / 60000) : 0 };
  }, [s, now]);

  if (!s) return <div className="card flex justify-center p-10"><Spinner className="size-7 text-gold" /></div>;
  const big = mode === "kiosk";
  const doneCount = s.items.filter((i) => i.done).length;

  return (
    <div className={cx("grid gap-4", big && "mx-auto w-full max-w-4xl")}>
      {/* Encabezado tipo tarjeta, como el cronograma en papel (sólo en la tablet) */}
      {big && <section className="card relative overflow-hidden px-5 py-6 text-center sm:px-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold-soft via-gold to-gold-soft" />
        <p className="text-xs tracking-[0.35em] text-gold uppercase">Cronograma</p>
        <h2 className={cx("mt-1 font-serif leading-tight font-semibold", big ? "text-4xl sm:text-5xl" : "text-3xl sm:text-4xl")}>{s.event.title}</h2>
        <p className="mt-1 text-muted first-letter:uppercase">{s.event.dateLabel} · desde las {s.event.startTime} h</p>
        {s.items.length > 0 && (
          <p className="mt-3 text-sm text-muted">
            {s.items.length} momentos{doneCount ? ` · ${doneCount} ${doneCount === 1 ? "realizado" : "realizados"}` : ""}
          </p>
        )}
      </section>}

      {/* Acciones */}
      <div className="flex flex-wrap items-center gap-2">
        <button className={cx("btn-gold", big && "min-h-14 rounded-2xl px-6 text-lg")} disabled={disabled} onClick={() => setDraft({ time: suggestNextTime(s), title: "", notes: "" })}>
          <Plus className="size-5" /> Agregar momento
        </button>
        {canImport && (
          <button className="btn-outline" disabled={disabled} onClick={() => setImportOpen(true)}><ClipboardPaste className="size-4" /> Pegar cronograma</button>
        )}
        {mode === "admin" && (
          <button className="btn-outline" disabled={!s.items.length} onClick={() => setShareOpen(true)}><MessageCircle className="size-4 text-ok" /> Enviar por WhatsApp</button>
        )}
        <PdfButton eventId={eventId} big={big} />
        {mode === "admin" && (
          <Link href={`/asistencia/${eventId}/cronograma`} className="btn-outline"><CalendarClock className="size-4" /> Abrir vista de tablet</Link>
        )}
        {doneCount > 0 && (
          <button className={cx("btn-ghost ml-auto text-muted", big && "min-h-12")} disabled={!!busy}
            onClick={() => confirmDialog("¿Desmarcar todos los momentos realizados?") && send("reset", `/api/events/${eventId}/schedule`, "POST", { action: "reset-done" }, "Se desmarcaron los momentos.")}>
            <RotateCcw className="size-4" /> Desmarcar todo
          </button>
        )}
      </div>

      {/* Línea de tiempo */}
      {s.items.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <CalendarClock className="mb-3 size-12 text-gold-light" />
          <div className="font-serif text-2xl font-semibold">Todavía no hay cronograma</div>
          <p className="mt-1 max-w-md text-muted">
            {canImport ? "Agregá los momentos de la fiesta uno por uno, o pegá el cronograma que ya tenés escrito." : "Agregá los momentos de la fiesta con el botón «Agregar momento»."}
          </p>
        </div>
      ) : (
        <ol className="relative grid gap-2.5">
          <span aria-hidden className={cx("absolute top-6 bottom-6 w-px bg-gold-light/60", big ? "left-[7.75rem]" : "left-[6.25rem]")} />
          {s.items.map((it) => {
            const isNow = live.current === it.id && !it.done;
            const isNext = live.next === it.id;
            return (
              <li key={it.id} className="relative flex items-stretch gap-3">
                <div className={cx("flex shrink-0 flex-col items-end justify-center pr-1", big ? "w-28" : "w-[5.5rem]")}>
                  <span className={cx("font-serif leading-none font-semibold tabular-nums", big ? "text-4xl" : "text-3xl", it.done ? "text-muted/60" : "text-gold")}>{it.time}</span>
                  <span className="text-[11px] tracking-widest text-muted uppercase">hs</span>
                </div>
                <span aria-hidden className={cx("relative z-10 mt-1 size-3.5 shrink-0 self-center rounded-full border-2", it.done ? "border-ok bg-ok" : isNow ? "border-gold bg-gold ring-4 ring-gold-soft" : "border-gold-light bg-surface")} />
                <div
                  className={cx(
                    "flex min-w-0 flex-1 items-center gap-2 rounded-2xl border pr-2 transition",
                    big ? "min-h-20" : "min-h-16",
                    it.done ? "border-ok/30 bg-ok-soft/60" : isNow ? "border-gold bg-gold-soft/60 shadow-md" : "border-line bg-surface hover:border-gold-light",
                  )}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setDraft({ id: it.id, time: it.time, title: it.title, notes: it.notes ?? "" })}
                    className={cx("min-w-0 flex-1 self-stretch rounded-2xl px-4 text-left transition active:scale-[0.99] disabled:cursor-default", big ? "py-3" : "py-2.5")}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {isNow && <span className="badge bg-gold text-white">Ahora</span>}
                      {isNext && !isNow && <span className="badge bg-sand text-ink/80"><Clock className="size-3" /> {live.nextIn <= 1 ? "Ya" : `En ${fmtMin(live.nextIn)}`}</span>}
                      <span className={cx("leading-snug", big ? "text-xl" : "text-lg", it.done && "text-muted line-through decoration-ok/50")}>{it.title}</span>
                    </div>
                    {it.notes ? (
                      <p className={cx("mt-1 flex items-start gap-1.5 text-gold", big ? "text-base" : "text-sm")}>
                        <StickyNote className="mt-0.5 size-4 shrink-0" /><span className="whitespace-pre-wrap">{it.notes}</span>
                      </p>
                    ) : (
                      !disabled && <p className="mt-0.5 flex items-center gap-1 text-xs text-muted/70"><Pencil className="size-3" /> Tocá para editar o anotar</p>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDone(it)}
                    disabled={disabled || busy === `done:${it.id}`}
                    aria-pressed={it.done}
                    aria-label={it.done ? "Desmarcar realizado" : "Marcar como realizado"}
                    className={cx(
                      "flex shrink-0 flex-col items-center justify-center rounded-xl border transition",
                      big ? "size-16" : "size-14",
                      it.done ? "border-ok bg-ok text-white" : "border-line bg-cream text-muted hover:border-ok hover:text-ok",
                    )}
                  >
                    {busy === `done:${it.id}` ? <Spinner /> : <Check className={big ? "size-7" : "size-6"} strokeWidth={2.5} />}
                    <span className="text-[10px] leading-none font-medium">{it.done ? "Hecho" : "Marcar"}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <ItemEditor draft={draft} startTime={s.event.startTime} busy={busy === "save"} onClose={() => setDraft(null)} onSave={save} onDelete={remove} />
      {canImport && <ImportModal open={importOpen} onClose={() => setImportOpen(false)} hasItems={s.items.length > 0}
        onImport={async (text, replace) => { if (await send("import", `/api/events/${eventId}/schedule`, "POST", { action: "import", text, replace }, "Cronograma cargado.")) setImportOpen(false); }}
        busy={busy === "import"} />}
      {mode === "admin" && <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} state={s} contacts={contacts} eventId={eventId} />}
    </div>
  );
}

function fmtMin(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** Propone una hora para el próximo momento: 30 minutos después del último. */
function suggestNextTime(s: ScheduleState) {
  const last = s.items[s.items.length - 1];
  if (!last) return s.event.startTime;
  const m = (toMinutes(last.time) + 30) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function PdfButton({ eventId, big }: { eventId: string; big: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={cx("btn-outline", big && "min-h-14 rounded-2xl px-5 text-base")} onClick={() => setOpen(true)}><FileText className="size-4 text-bad" /> Descargar PDF</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Descargar cronograma">
        <div className="grid gap-3">
          <a className="flex min-h-16 items-center gap-3 rounded-2xl border border-line px-4 hover:border-gold-light hover:bg-gold-soft/40" href={`/api/events/${eventId}/schedule/pdf`} onClick={() => setOpen(false)}>
            <FileText className="size-6 text-bad" />
            <span><span className="block font-medium">Para el cliente</span><span className="text-sm text-muted">Sólo horarios y actividades.</span></span>
          </a>
          <a className="flex min-h-16 items-center gap-3 rounded-2xl border border-line px-4 hover:border-gold-light hover:bg-gold-soft/40" href={`/api/events/${eventId}/schedule/pdf?notes=1`} onClick={() => setOpen(false)}>
            <StickyNote className="size-6 text-gold" />
            <span><span className="block font-medium">Con anotaciones</span><span className="text-sm text-muted">Incluye las notas internas de cada momento.</span></span>
          </a>
        </div>
      </Modal>
    </>
  );
}

function ItemEditor({ draft, startTime, busy, onClose, onSave, onDelete }: {
  draft: Draft | null; startTime: string; busy: boolean; onClose: () => void; onSave: (d: Draft) => void; onDelete: (id: string) => void;
}) {
  const [d, setD] = useState<Draft | null>(draft);
  const [err, setErr] = useState("");
  useEffect(() => { setD(draft); setErr(""); }, [draft]);
  if (!d) return null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!d.title.trim()) return setErr("Escribí o elegí la actividad.");
    onSave(d);
  };
  return (
    <Modal open={!!draft} onClose={onClose} wide title={d.id ? "Editar momento" : "Nuevo momento"}
      footer={
        <>
          {d.id && <button type="button" className="btn-danger min-h-12" disabled={busy} onClick={() => onDelete(d.id!)}><Trash2 className="size-4" /> Quitar</button>}
          <button type="button" className="btn-ghost ml-auto min-h-12" onClick={onClose}>Cancelar</button>
          <button form="schedule-item-form" className="btn-primary min-h-12 min-w-36 text-base" disabled={busy}>{busy ? <Spinner /> : "Guardar"}</button>
        </>
      }>
      <form id="schedule-item-form" className="grid gap-5" onSubmit={submit}>
        <div>
          <span className="label">Hora</span>
          <TouchTimePicker value={d.time} startTime={startTime} onChange={(time) => setD({ ...d, time })} />
        </div>
        <div>
          <span className="label">Actividad</span>
          <input className="input min-h-14 rounded-2xl text-lg" value={d.title} maxLength={120} placeholder="Por ejemplo: Entrada de la novia"
            onChange={(e) => { setD({ ...d, title: e.target.value }); setErr(""); }} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SCHEDULE_SUGGESTIONS.map((x) => (
              <button type="button" key={x} onClick={() => { setD({ ...d, title: x }); setErr(""); }}
                className={cx("min-h-10 rounded-full border px-3.5 text-sm transition", d.title === x ? "border-gold bg-gold text-white" : "border-line bg-cream text-ink/80 hover:border-gold-light")}>
                {x}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">Anotaciones</span>
          <textarea className="input min-h-28 rounded-2xl py-3 text-base" value={d.notes} maxLength={1000}
            placeholder="Lo que haga falta recordar: avisar al DJ, la torta está en cocina, etc."
            onChange={(e) => setD({ ...d, notes: e.target.value })} />
        </div>
        {err && <p className="text-sm text-bad">{err}</p>}
      </form>
    </Modal>
  );
}

/** Selector de hora táctil: botones grandes, sin teclado. Las horas empiezan cerca del inicio del evento. */
function TouchTimePicker({ value, startTime, onChange }: { value: string; startTime: string; onChange: (v: string) => void }) {
  const [h, m] = value.split(":");
  const startH = Number(startTime.split(":")[0]) || 20;
  const hours = Array.from({ length: 24 }, (_, i) => String((startH - 3 + 24 + i) % 24).padStart(2, "0"));
  const minutes = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
  return (
    <div className="grid gap-3 rounded-2xl bg-cream p-3 sm:grid-cols-[auto_1fr] sm:items-start">
      <div className="flex items-center justify-center rounded-xl bg-surface px-5 py-3 ring-1 ring-line sm:min-w-32 sm:flex-col">
        <span className="font-serif text-5xl leading-none font-semibold text-gold tabular-nums">{h}:{m}</span>
        <span className="ml-2 text-sm text-muted sm:mt-1 sm:ml-0">hs</span>
      </div>
      <div className="grid gap-3">
        <div>
          <div className="mb-1 text-xs tracking-wider text-muted uppercase">Hora</div>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
            {hours.map((x) => (
              <button type="button" key={x} onClick={() => onChange(`${x}:${m}`)}
                className={cx("min-h-11 rounded-lg text-base tabular-nums transition", x === h ? "bg-gold font-semibold text-white" : "bg-surface ring-1 ring-line hover:ring-gold-light")}>
                {x}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs tracking-wider text-muted uppercase">Minutos</div>
          <div className="grid grid-cols-6 gap-1.5">
            {minutes.map((x) => (
              <button type="button" key={x} onClick={() => onChange(`${h}:${x}`)}
                className={cx("min-h-11 rounded-lg text-base tabular-nums transition", x === m ? "bg-ink font-semibold text-cream" : "bg-surface ring-1 ring-line hover:ring-gold-light")}>
                :{x}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ImportModal({ open, onClose, hasItems, onImport, busy }: { open: boolean; onClose: () => void; hasItems: boolean; onImport: (text: string, replace: boolean) => void; busy: boolean }) {
  const [text, setText] = useState("");
  const [replace, setReplace] = useState(true);
  useEffect(() => { if (open) { setText(""); setReplace(true); } }, [open]);
  const preview = useMemo(() => parseScheduleText(text), [text]);
  return (
    <Modal open={open} onClose={onClose} wide title="Pegar cronograma">
      <div className="grid gap-4">
        <p className="text-muted">Pegá el cronograma tal como lo tenés escrito. Se toman las líneas que empiezan con una hora (por ejemplo «20:00hs……Llegada de invitados»); los títulos y la fecha se ignoran.</p>
        <textarea className="input min-h-56 py-3 font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)}
          placeholder={"20:00hs………Llegada de Invitados\n20:30……….…Entrada de la novia\n20:45hs………Ceremonia"} />
        {text.trim() && (
          <div className="rounded-xl bg-cream p-3">
            <div className="mb-1 text-sm font-medium">{preview.length ? `Se van a cargar ${preview.length} momentos:` : "No se encontraron horarios en el texto."}</div>
            <ul className="grid max-h-48 gap-0.5 overflow-auto text-sm">
              {preview.map((p, i) => <li key={i}><span className="font-semibold text-gold tabular-nums">{p.time}</span> · {p.title}</li>)}
            </ul>
          </div>
        )}
        {hasItems && (
          <div className="flex rounded-xl bg-cream p-1">
            {([[true, "Reemplazar el cronograma actual"], [false, "Agregar a lo que ya hay"]] as const).map(([v, l]) => (
              <button type="button" key={String(v)} onClick={() => setReplace(v)} className={cx("min-h-10 flex-1 rounded-lg text-sm", replace === v ? "bg-surface shadow-sm" : "text-muted")}>{l}</button>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={busy || !preview.length} onClick={() => onImport(text, hasItems ? replace : false)}>{busy ? <Spinner /> : "Cargar cronograma"}</button>
        </div>
      </div>
    </Modal>
  );
}

function ShareModal({ open, onClose, state, contacts, eventId }: { open: boolean; onClose: () => void; state: ScheduleState; contacts: { name: string; phone: string }[]; eventId: string }) {
  const [to, setTo] = useState(0);
  const toast = useToast();
  const text = scheduleWhatsAppText({ title: state.event.title, dateLabel: state.event.dateLabel, venue: state.event.venue, items: state.items });
  const phone = contacts[to] ? toWhatsAppNumber(contacts[to].phone) : "";
  const open_ = () => {
    if (!phone) return toast("error", "Ese contacto no tiene un celular válido.");
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank");
    onClose();
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast("ok", "Cronograma copiado."); } catch { window.prompt("Copiá el cronograma:", text); }
  };
  return (
    <Modal open={open} onClose={onClose} wide title="Enviar cronograma por WhatsApp">
      <div className="grid gap-4">
        {contacts.length > 1 && (
          <label className="block max-w-md">
            <span className="label">Enviar a</span>
            <select className="input" value={to} onChange={(e) => setTo(Number(e.target.value))}>
              {contacts.map((c, i) => <option key={i} value={i}>{c.name} · {c.phone}</option>)}
            </select>
          </label>
        )}
        {contacts.length === 1 && <p className="text-muted">Se abre WhatsApp con el mensaje listo para {contacts[0].name} ({contacts[0].phone}).</p>}
        <pre className="max-h-80 overflow-auto rounded-xl bg-cream p-4 font-sans text-sm whitespace-pre-wrap">{text}</pre>
        <p className="text-sm text-muted">Las anotaciones internas no se envían. Si preferís mandar el PDF, <a className="text-gold underline" href={`/api/events/${eventId}/schedule/pdf`}>descargalo</a> y adjuntalo en el chat.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn-outline" onClick={copy}>Copiar texto</button>
          <button className="btn-gold" onClick={open_}><MessageCircle className="size-4" /> Abrir WhatsApp</button>
        </div>
      </div>
    </Modal>
  );
}
