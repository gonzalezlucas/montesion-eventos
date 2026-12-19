"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Search, X, Maximize, Minimize, UserPlus, Check, Undo2, WifiOff, Users, Briefcase, RefreshCw, Salad } from "lucide-react";
import { api, fTime, norm } from "@/lib/client";
import { Field, Modal, Spinner, useToast, cx } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VendorFields, emptyVendor } from "@/components/events/VendorForm";
import { KioskSwitch } from "@/components/schedule/KioskSwitch";

type Row = {
  id: string; kind: "guest" | "vendor"; firstName: string; lastName: string; key: string;
  table: string | null; tableNumber: number | null; role: string | null; checkedInAt: string | null; checkedInBy: string | null; diet?: string | null;
};
type Sync = { serverTime: string; full: boolean; hasTables: boolean; counts: { guests: number; vendors: number }; rows: Row[] };

const POLL_MS = 3000;
const FULL_MS = 30000;
const collator = new Intl.Collator("es", { sensitivity: "base" });

export function AttendanceScreen({ event, user }: { event: { id: string; title: string; date: string; hasTables: boolean; status: string }; user: { name: string; canAddLate: boolean; isManager: boolean } }) {
  const [rows, setRows] = useState<Map<string, Row>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [online, setOnline] = useState(true);
  const [tab, setTab] = useState<"guest" | "vendor">("guest");
  const [filter, setFilter] = useState<"all" | "pending" | "present">("all");
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [undoRow, setUndoRow] = useState<Row | null>(null);
  const [late, setLate] = useState(false);
  const [full, setFull] = useState(false);
  const since = useRef<string | null>(null);
  const lastFull = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const device = useRef("");

  useEffect(() => {
    let d = localStorage.getItem("ms-device");
    if (!d) {
      d = `Tablet ${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      localStorage.setItem("ms-device", d);
    }
    device.current = d;
  }, []);

  const sync = useCallback(async (forceFull = false) => {
    const doFull = forceFull || !since.current || Date.now() - lastFull.current > FULL_MS;
    try {
      const r = await api<Sync>(`/api/events/${event.id}/attendance${doFull ? "" : `?since=${encodeURIComponent(since.current!)}`}`);
      setRows((prev) => {
        const m = doFull ? new Map<string, Row>() : new Map(prev);
        for (const row of r.rows) m.set(`${row.kind}:${row.id}`, row);
        return m;
      });
      since.current = r.serverTime;
      if (doFull) lastFull.current = Date.now();
      setOnline(true);
      setLoaded(true);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setOnline(false);
    }
  }, [event.id]);

  useEffect(() => {
    sync(true);
    const t = setInterval(() => sync(), POLL_MS);
    const vis = () => document.visibilityState === "visible" && sync(true);
    const on = () => sync(true);
    const off = () => setOnline(false);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [sync]);

  // Mantener la pantalla encendida mientras se usa
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, []);

  useEffect(() => {
    const h = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => toast("info", "Este dispositivo no permite pantalla completa desde el navegador. Agregá la app a la pantalla de inicio."));
  };

  const all = useMemo(() => [...rows.values()], [rows]);
  const ofKind = useMemo(() => all.filter((r) => r.kind === tab).sort((a, b) => collator.compare(a.lastName, b.lastName) || collator.compare(a.firstName, b.firstName)), [all, tab]);
  const total = ofKind.length;
  const presentCount = ofKind.filter((r) => r.checkedInAt).length;
  const list = useMemo(() => {
    const terms = norm(q).split(" ").filter(Boolean);
    return ofKind.filter((r) => {
      if (filter === "pending" && r.checkedInAt) return false;
      if (filter === "present" && !r.checkedInAt) return false;
      if (!terms.length) return true;
      const hay = `${r.key} ${norm(r.table || "")} ${r.tableNumber ?? ""} ${norm(r.role || "")}`;
      return terms.every((t) => hay.includes(t));
    });
  }, [ofKind, q, filter]);

  const mark = async (r: Row, action: "in" | "undo") => {
    const k = `${r.kind}:${r.id}`;
    if (pending.has(k)) return;
    setPending((p) => new Set(p).add(k));
    try {
      const res = await api<{ changed: boolean; checkedInAt: string | null; checkedInBy: string | null; message?: string }>(`/api/events/${event.id}/attendance`, {
        body: { kind: r.kind, personId: r.id, action, device: device.current },
      });
      // Sólo se pinta como presente cuando el servidor confirmó el guardado.
      setRows((m) => new Map(m).set(k, { ...r, checkedInAt: res.checkedInAt, checkedInBy: res.checkedInBy }));
      setOnline(true);
      if (!res.changed && res.message) toast("info", res.message);
      else if (action === "in") toast("ok", `Ingreso registrado: ${r.lastName}, ${r.firstName}`);
      else toast("ok", `Ingreso revertido: ${r.lastName}, ${r.firstName}`);
      if (action === "in" && q) {
        setQ("");
        searchRef.current?.focus();
      }
    } catch (e) {
      toast("error", `No se guardó. ${(e as Error).message}`);
      if ((e as { status?: number }).status === 0) setOnline(false);
    } finally {
      setPending((p) => {
        const n = new Set(p);
        n.delete(k);
        return n;
      });
    }
  };

  const T = event.hasTables;
  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      {!online && (
        <div className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-bad px-4 py-2.5 text-center font-medium text-white" role="alert">
          <WifiOff className="size-5" /> Sin conexión con el servidor. Los ingresos no se pueden registrar hasta recuperar la conexión.
          <button className="ml-2 rounded-lg bg-white/20 px-3 py-1 text-sm" onClick={() => sync(true)}><RefreshCw className="inline size-4" /> Reintentar</button>
        </div>
      )}
      <header className="border-b border-line bg-surface px-3 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href={user.isManager ? `/eventos/${event.id}?tab=asistencia` : "/asistencia"} className="btn-ghost btn-sm" aria-label="Volver"><ArrowLeft className="size-5" /></Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/api/logo" alt="Montesion" className="logo-img hidden h-10 w-auto md:block" />
          <div className="min-w-0 flex-1 md:border-l md:border-line md:pl-4">
            <div className="truncate text-xs tracking-[0.25em] text-gold uppercase">Control de asistencia</div>
            <div className="truncate font-serif text-xl font-semibold sm:text-2xl">{event.title}</div>
          </div>
          <span className={cx("hidden items-center gap-1.5 text-xs xl:flex", online ? "text-ok" : "text-bad")}>
            <span className={cx("size-2 rounded-full", online ? "bg-ok" : "bg-bad")} />{online ? "Conectado" : "Sin conexión"}
          </span>
          <KioskSwitch eventId={event.id} active="guests" />
          {user.canAddLate && (
            <button className="btn-outline btn-sm" onClick={() => setLate(true)}><UserPlus className="size-4" /><span className="hidden md:inline">Último momento</span></button>
          )}
          <ThemeToggle className="btn-outline btn-sm" />
          <button className="btn-outline btn-sm" onClick={toggleFull} aria-label="Pantalla completa">{full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}</button>
        </div>
      </header>

      <div className="sticky top-0 z-30 border-b border-line bg-cream/95 px-3 pt-3 pb-3 backdrop-blur sm:px-6">
        <div className="mx-auto grid max-w-6xl gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-surface p-1 ring-1 ring-line">
              {([["guest", "Invitados", Users], ["vendor", "Proveedores", Briefcase]] as const).map(([k, l, Icon]) => (
                <button key={k} onClick={() => setTab(k)} className={cx("flex min-h-11 items-center gap-2 rounded-lg px-4 text-[15px]", tab === k ? "bg-ink text-cream" : "text-ink/70")}>
                  <Icon className="size-4" />{l}
                </button>
              ))}
            </div>
            <div className="ml-auto grid grid-cols-3 gap-2 text-center">
              {[["Total", total, "text-ink"], ["Presentes", presentCount, "text-ok"], ["Pendientes", total - presentCount, "text-warn"]].map(([l, v, c]) => (
                <div key={l as string} className="min-w-20 rounded-xl bg-surface px-3 py-1.5 ring-1 ring-line">
                  <div className={cx("font-serif text-2xl leading-tight font-semibold", c as string)}>{v}</div>
                  <div className="text-[11px] text-muted uppercase">{l}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
              <input
                ref={searchRef}
                className="input min-h-14 rounded-2xl pr-12 pl-12 text-lg"
                placeholder={tab === "guest" ? `Buscar por apellido o nombre${T ? " o mesa" : ""}` : "Buscar proveedor"}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
              />
              {q && <button className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1.5 text-muted hover:bg-sand" onClick={() => { setQ(""); searchRef.current?.focus(); }} aria-label="Limpiar búsqueda"><X className="size-5" /></button>}
            </div>
            <div className="flex rounded-2xl bg-surface p-1 ring-1 ring-line">
              {([["all", "Todos"], ["pending", "Pendientes"], ["present", "Presentes"]] as const).map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)} className={cx("min-h-12 rounded-xl px-4 text-[15px]", filter === k ? "bg-gold text-white" : "text-ink/70")}>{l}</button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-6">
        {!loaded ? (
          <div className="flex justify-center py-20"><Spinner className="size-8 text-gold" /></div>
        ) : list.length === 0 ? (
          <div className="py-16 text-center text-muted">
            <div className="font-serif text-2xl text-ink">{q ? "No se encontraron personas" : "No hay personas en esta lista"}</div>
            {q && user.canAddLate && <button className="btn-outline mt-4" onClick={() => setLate(true)}><UserPlus className="size-4" /> Cargar invitado de último momento</button>}
          </div>
        ) : (
          <ul className="grid gap-2.5 landscape:md:grid-cols-2 xl:grid-cols-2">
            {list.map((r) => {
              const k = `${r.kind}:${r.id}`;
              const busy = pending.has(k);
              const present = Boolean(r.checkedInAt);
              return (
                <li key={k} className={cx("flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors", present ? "border-ok/40 bg-ok-soft" : "border-line bg-surface")}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[19px] leading-tight">
                      <span className="font-semibold">{r.lastName}</span>, {r.firstName}
                    </div>
                    <div className="mt-0.5 text-[15px] text-muted">
                      {r.kind === "guest" ? (T ? r.table || "Sin mesa" : "") : r.role}
                      {r.diet && <span className="text-gold" title={`Alimentación especial: ${r.diet}`}>{T ? " · " : ""}<Salad className="mb-0.5 inline size-4" /> {r.diet}</span>}
                      {present && <span className="text-ok"> · Ingresó {fTime(r.checkedInAt)}{r.checkedInBy ? ` · ${r.checkedInBy}` : ""}</span>}
                    </div>
                  </div>
                  {present ? (
                    <div className="flex items-center gap-1">
                      <span className="flex min-h-12 items-center gap-1.5 rounded-xl bg-ok px-4 font-medium text-white"><Check className="size-5" /> Presente</span>
                      <button className="btn-ghost min-h-12 px-3 text-muted" disabled={busy} onClick={() => setUndoRow(r)} aria-label="Revertir ingreso" title="Revertir ingreso">
                        {busy ? <Spinner /> : <Undo2 className="size-5" />}
                      </button>
                    </div>
                  ) : (
                    <button className="btn-primary min-h-14 min-w-44 rounded-xl text-base" disabled={busy || !online || event.status === "CANCELLED"} onClick={() => mark(r, "in")}>
                      {busy ? <><Spinner /> Guardando…</> : "Confirmar ingreso"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <Modal open={!!undoRow} onClose={() => setUndoRow(null)} title="Revertir ingreso">
        {undoRow && (
          <div className="grid gap-4">
            <p className="text-lg">¿Revertir el ingreso de <strong>{undoRow.lastName}, {undoRow.firstName}</strong>?</p>
            <p className="text-sm text-muted">Usalo sólo si el ingreso se registró por error. Queda registrado en el historial.</p>
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setUndoRow(null)}>Cancelar</button>
              <button className="btn-danger" onClick={() => { const r = undoRow; setUndoRow(null); mark(r, "undo"); }}>Revertir ingreso</button>
            </div>
          </div>
        )}
      </Modal>
      {user.canAddLate && <LateAdd open={late} onClose={() => setLate(false)} eventId={event.id} hasTables={T} defaultKind={tab} initial={q} onDone={() => { setLate(false); setQ(""); sync(true); }} />}
    </div>
  );
}

function LateAdd({ open, onClose, eventId, hasTables, defaultKind, initial, onDone }: { open: boolean; onClose: () => void; eventId: string; hasTables: boolean; defaultKind: "guest" | "vendor"; initial: string; onDone: () => void }) {
  const [kind, setKind] = useState(defaultKind);
  const [g, setG] = useState({ lastName: "", firstName: "", tableNumber: "" });
  const [v, setV] = useState({ ...emptyVendor });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const toast = useToast();
  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    const parts = initial.trim().split(/\s+/);
    setG({ lastName: parts[0] ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) : "", firstName: parts.slice(1).join(" "), tableNumber: "" });
    setV({ ...emptyVendor });
    setErr("");
  }, [open, defaultKind, initial]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      if (kind === "guest") await api(`/api/events/${eventId}/guests`, { body: { ...g, tableNumber: hasTables && g.tableNumber ? Number(g.tableNumber) : null, late: true } });
      else await api(`/api/events/${eventId}/vendors`, { body: { ...v, late: true } });
      toast("ok", "Persona agregada. Ahora podés confirmar su ingreso.");
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Carga de último momento">
      <form className="grid gap-4" onSubmit={submit}>
        <div className="flex rounded-xl bg-cream p-1">
          {([["guest", "Invitado"], ["vendor", "Proveedor"]] as const).map(([k, l]) => (
            <button type="button" key={k} onClick={() => setKind(k)} className={cx("min-h-10 flex-1 rounded-lg", kind === k ? "bg-surface shadow-sm" : "text-muted")}>{l}</button>
          ))}
        </div>
        {kind === "guest" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Apellido"><input className="input" required value={g.lastName} onChange={(e) => setG({ ...g, lastName: e.target.value })} /></Field>
            <Field label="Nombre"><input className="input" required value={g.firstName} onChange={(e) => setG({ ...g, firstName: e.target.value })} /></Field>
            {hasTables && <Field label="Mesa (opcional)"><input className="input" type="number" min={1} value={g.tableNumber} onChange={(e) => setG({ ...g, tableNumber: e.target.value })} /></Field>}
          </div>
        ) : (
          <VendorFields value={v} onChange={setV} />
        )}
        {err && <p className="text-sm text-bad">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={busy}>{busy ? <Spinner /> : "Agregar"}</button>
        </div>
      </form>
    </Modal>
  );
}
