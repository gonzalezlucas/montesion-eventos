"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Pencil, Trash2, Check, X, ListPlus, Lock, CheckCircle2, Briefcase, Users, Search, Salad, AlertCircle } from "lucide-react";
import { DietFields, DietBadge, type DietValue } from "@/components/DietFields";
import { dietText } from "@/lib/labels";
import { api, norm } from "@/lib/client";
import { LIST_STATUS } from "@/lib/labels";
import { Field, Modal, Spinner, useToast, cx } from "@/components/ui";
import { BulkAdd } from "@/components/events/BulkAdd";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Credit } from "@/components/Credit";
import { VendorFields, emptyVendor, type VendorValues } from "@/components/events/VendorForm";

type G = { id: string; firstName: string; lastName: string; tableNumber: number | null; tableName: string | null; dietTypes: string[]; dietNotes: string | null };
type V = { id: string; firstName: string; lastName: string; role: string; phone: string | null; notes: string | null };
type Snap = {
  event: { title: string; date: string; hasTables: boolean; listStatus: keyof typeof LIST_STATUS; tableCount: number | null; hasSpecialDiets: boolean | null };
  tables: { number: number; name: string | null }[];
  guests: G[];
  vendors: V[];
};

export function GuestForm({ token }: { token: string }) {
  const [s, setS] = useState<Snap | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [g, setG] = useState({ lastName: "", firstName: "", tableNumber: "" });
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState({ lastName: "", firstName: "", tableNumber: "" });
  const [bulk, setBulk] = useState(false);
  const [vendor, setVendor] = useState<{ id?: string; v: VendorValues } | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [q, setQ] = useState("");
  const [diet, setDiet] = useState<{ id: string | null; v: DietValue } | null>(null);
  const [dq, setDq] = useState("");
  const dietRef = useRef<HTMLElement>(null);
  const lastRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const base = `/api/public/${encodeURIComponent(token)}`;

  const load = useCallback(() => api<Snap>(base).then(setS).catch((e) => setError(e.message)), [base]);
  useEffect(() => { load(); }, [load]);

  const call = async (url: string, method: string, body?: unknown) => {
    try {
      const r = await api<Snap>(url, { method, body });
      setS(r);
      return true;
    } catch (e) {
      toast("error", (e as Error).message);
      if ((e as { status?: number }).status === 423) load();
      return false;
    }
  };

  if (error) return <Shell><div className="card p-8 text-center"><Lock className="mx-auto mb-3 size-10 text-gold-light" /><p className="text-lg">{error}</p></div></Shell>;
  if (!s) return <Shell><div className="flex justify-center py-20"><Spinner className="size-8 text-gold" /></div></Shell>;

  const T = s.event.hasTables;
  const closed = s.event.listStatus === "CLOSED";
  const tableLabel = (x: G) => (x.tableNumber == null ? "Sin mesa" : x.tableName || `Mesa ${x.tableNumber}`);
  const dietGuests = s.guests.filter((x) => x.dietTypes.length).sort((a, b) => a.lastName.localeCompare(b.lastName, "es"));
  const dietPick = s.guests.filter((x) => !x.dietTypes.length && (!dq || norm(`${x.lastName} ${x.firstName} ${x.firstName}`).includes(norm(dq)))).sort((a, b) => a.lastName.localeCompare(b.lastName, "es"));
  const shown = s.guests.filter((x) => !q || norm(`${x.lastName} ${x.firstName}`).includes(norm(q)));

  if (done)
    return (
      <Shell>
        <div className="card p-8 text-center">
          <CheckCircle2 className="mx-auto mb-3 size-14 text-ok" strokeWidth={1.4} />
          <h2 className="text-3xl font-semibold">¡Gracias!</h2>
          <p className="mt-2 text-lg">El listado de invitados fue recibido correctamente por Montesion Eventos.</p>
          <p className="mt-4 text-sm text-muted">{s.guests.length} invitados · {s.vendors.length} proveedores. Si necesitás hacer cambios, podés volver a ingresar con el mismo enlace.</p>
          {!closed && <button className="btn-outline mt-5" onClick={() => setDone(false)}>Volver al listado</button>}
        </div>
      </Shell>
    );

  return (
    <Shell>
      <div className="card p-5 text-center">
        <p className="text-xs tracking-[0.3em] text-gold uppercase">Listado de invitados</p>
        <h1 className="mt-1 text-3xl leading-tight font-semibold">{s.event.title}</h1>
        <p className="text-muted">{s.event.date}</p>
        <div className="mt-4 flex justify-center gap-2">
          <div className="rounded-xl bg-cream px-4 py-2"><div className="font-serif text-3xl font-semibold">{s.guests.length}</div><div className="text-xs text-muted">Invitados cargados</div></div>
          <div className="rounded-xl bg-cream px-4 py-2"><div className="pt-1 text-[15px] font-medium">{LIST_STATUS[s.event.listStatus]}</div><div className="text-xs text-muted">Estado del listado</div></div>
        </div>
        {closed && <p className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-sand px-3 py-2 text-sm"><Lock className="size-4" /> La recepción de datos está cerrada. Podés consultar el listado pero no modificarlo.</p>}
        {!closed && <p className="mt-3 text-xs text-muted">Los cambios se guardan automáticamente. Podés salir y continuar otro día con el mismo enlace.</p>}
      </div>

      {!closed && (
        <form
          className="card grid gap-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const ok = await call(`${base}/guests`, "POST", { ...g, tableNumber: T && g.tableNumber ? Number(g.tableNumber) : null });
            setBusy(false);
            if (ok) {
              setG((x) => ({ lastName: "", firstName: "", tableNumber: x.tableNumber }));
              lastRef.current?.focus();
            }
          }}
        >
          <h2 className="flex items-center gap-2 text-2xl font-semibold"><Users className="size-5 text-gold" /> Agregar invitado</h2>
          <Field label="Apellido"><input ref={lastRef} className="input" required autoComplete="off" value={g.lastName} onChange={(e) => setG({ ...g, lastName: e.target.value })} /></Field>
          <Field label="Nombre"><input className="input" required autoComplete="off" value={g.firstName} onChange={(e) => setG({ ...g, firstName: e.target.value })} /></Field>
          {T && (
            <Field label="Número de mesa">
              {s.tables.length > 0 && s.event.tableCount ? (
                <select className="input" value={g.tableNumber} onChange={(e) => setG({ ...g, tableNumber: e.target.value })}>
                  <option value="">Sin asignar</option>
                  {s.tables.map((t) => <option key={t.number} value={t.number}>{t.name ? `${t.name} (${t.number})` : `Mesa ${t.number}`}</option>)}
                </select>
              ) : (
                <input className="input" type="number" inputMode="numeric" min={1} max={999} value={g.tableNumber} onChange={(e) => setG({ ...g, tableNumber: e.target.value })} />
              )}
            </Field>
          )}
          <button className="btn-primary min-h-12" disabled={busy}>{busy ? <Spinner /> : <><Plus className="size-5" /> Agregar invitado</>}</button>
          <button type="button" className="btn-outline" onClick={() => setBulk(true)}><ListPlus className="size-4" /> Carga múltiple (pegar un listado)</button>
        </form>
      )}

      <section className="card">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <h2 className="mr-auto text-2xl font-semibold">Invitados cargados</h2>
          <span className="badge bg-gold-soft text-gold">{s.guests.length}</span>
        </div>
        {s.guests.length > 8 && (
          <div className="relative border-b border-line px-5 py-2">
            <Search className="pointer-events-none absolute top-1/2 left-8 size-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Buscar en el listado" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
        {s.guests.length === 0 ? <p className="px-5 py-8 text-center text-muted">Todavía no cargaste invitados.</p> : (
          <ul className="divide-y divide-line/60">
            {shown.map((x) => (
              <li key={x.id} className="px-5 py-3">
                {editing === x.id ? (
                  <form className="grid gap-2" onSubmit={async (e) => {
                    e.preventDefault();
                    if (await call(`${base}/guests/${x.id}`, "PATCH", { ...edit, ...(T ? { tableNumber: edit.tableNumber ? Number(edit.tableNumber) : null } : {}) })) setEditing(null);
                  }}>
                    <div className={cx("grid gap-2", T ? "grid-cols-[1fr_1fr_80px]" : "grid-cols-2")}>
                      <input className="input" required value={edit.lastName} onChange={(e) => setEdit({ ...edit, lastName: e.target.value })} aria-label="Apellido" />
                      <input className="input" required value={edit.firstName} onChange={(e) => setEdit({ ...edit, firstName: e.target.value })} aria-label="Nombre" />
                      {T && <input className="input" type="number" min={1} value={edit.tableNumber} onChange={(e) => setEdit({ ...edit, tableNumber: e.target.value })} aria-label="Mesa" />}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(null)}><X className="size-4" /> Cancelar</button>
                      <button className="btn-primary btn-sm"><Check className="size-4" /> Guardar</button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[16px]"><strong className="font-semibold">{x.lastName}</strong>, {x.firstName} <DietBadge types={x.dietTypes} notes={x.dietNotes} /></div>
                      {T && <div className={cx("text-sm", x.tableNumber == null ? "text-warn" : "text-muted")}>{tableLabel(x)}</div>}
                    </div>
                    {!closed && (
                      <>
                        <button className="btn-ghost btn-sm" onClick={() => { setEditing(x.id); setEdit({ lastName: x.lastName, firstName: x.firstName, tableNumber: x.tableNumber?.toString() ?? "" }); }} aria-label="Editar"><Pencil className="size-4" /></button>
                        <button className="btn-ghost btn-sm text-bad" onClick={() => window.confirm(`¿Eliminar a ${x.lastName}, ${x.firstName}?`) && call(`${base}/guests/${x.id}`, "DELETE")} aria-label="Eliminar"><Trash2 className="size-4" /></button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <h2 className="mr-auto flex items-center gap-2 text-2xl font-semibold"><Briefcase className="size-5 text-gold" /> Extras y proveedores</h2>
          <span className="badge bg-gold-soft text-gold">{s.vendors.length}</span>
        </div>
        <p className="px-5 pt-3 text-sm text-muted">Fotógrafo, DJ, decoración y demás personal externo. No se cuentan como invitados.</p>
        <ul className="divide-y divide-line/60">
          {s.vendors.map((v) => (
            <li key={v.id} className="flex items-center gap-2 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate"><strong className="font-semibold">{v.lastName}</strong>, {v.firstName}</div>
                <div className="text-sm text-muted">{v.role}{v.phone ? ` · ${v.phone}` : ""}</div>
              </div>
              {!closed && (
                <>
                  <button className="btn-ghost btn-sm" onClick={() => setVendor({ id: v.id, v: { lastName: v.lastName, firstName: v.firstName, role: v.role, phone: v.phone ?? "", notes: v.notes ?? "" } })} aria-label="Editar"><Pencil className="size-4" /></button>
                  <button className="btn-ghost btn-sm text-bad" onClick={() => window.confirm(`¿Eliminar a ${v.lastName}, ${v.firstName}?`) && call(`${base}/vendors/${v.id}`, "DELETE")} aria-label="Eliminar"><Trash2 className="size-4" /></button>
                </>
              )}
            </li>
          ))}
        </ul>
        {!closed && <div className="p-5 pt-3"><button className="btn-outline w-full" onClick={() => setVendor({ v: { ...emptyVendor } })}><Plus className="size-4" /> Agregar proveedor</button></div>}
      </section>

      <section ref={dietRef} className={cx("card", !closed && s.guests.length > 0 && s.event.hasSpecialDiets == null && "ring-2 ring-gold-light")}>
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <h2 className="mr-auto flex items-center gap-2 text-2xl font-semibold"><Salad className="size-5 text-gold" /> Alimentación especial</h2>
          {dietGuests.length > 0 && <span className="badge bg-gold-soft text-gold">{dietGuests.length}</span>}
        </div>
        <div className="grid gap-3 p-5">
          <p className="text-[16px] font-medium">¿Hay algún invitado con alimentación especial? <span className="text-bad">*</span></p>
          <p className="-mt-2 text-sm text-muted">Por ejemplo: celíacos, vegetarianos, veganos, sin lactosa, diabéticos o con alergias.</p>
          <div className="grid grid-cols-2 gap-2">
            {([[true, "Sí"], [false, "No"]] as const).map(([val, l]) => (
              <button key={l} type="button" disabled={closed} aria-pressed={s.event.hasSpecialDiets === val}
                className={cx("btn min-h-12 border text-[16px]", s.event.hasSpecialDiets === val ? "border-gold bg-gold-soft text-ink" : "border-line bg-surface text-ink/75 hover:border-gold-light")}
                onClick={async () => {
                  if (s.event.hasSpecialDiets === val) return;
                  if (!val && dietGuests.length && !window.confirm(`Se quitará la alimentación especial de ${dietGuests.length} invitado${dietGuests.length === 1 ? "" : "s"}. ¿Continuar?`)) return;
                  await call(`${base}/diets`, "POST", { answer: val });
                }}>
                {l}
              </button>
            ))}
          </div>
          {s.event.hasSpecialDiets && (
            <>
              {dietGuests.length === 0 ? (
                <p className="flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn"><AlertCircle className="size-4 shrink-0" /> Indicá qué invitados tienen alimentación especial.</p>
              ) : (
                <ul className="divide-y divide-line/60 rounded-xl border border-line">
                  {dietGuests.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate"><strong className="font-semibold">{x.lastName}</strong>, {x.firstName}</div>
                        <div className="text-sm text-ok">{dietText(x.dietTypes, x.dietNotes)}</div>
                      </div>
                      {!closed && (
                        <>
                          <button className="btn-ghost btn-sm" aria-label="Editar" onClick={() => setDiet({ id: x.id, v: { dietTypes: x.dietTypes, dietNotes: x.dietNotes ?? "" } })}><Pencil className="size-4" /></button>
                          <button className="btn-ghost btn-sm text-bad" aria-label="Quitar" onClick={() => call(`${base}/guests/${x.id}`, "PATCH", { dietTypes: [], dietNotes: null })}><X className="size-4" /></button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {!closed && (
                <button className="btn-outline" disabled={!s.guests.length} onClick={() => { setDq(""); setDiet({ id: null, v: { dietTypes: [], dietNotes: "" } }); }}>
                  <Plus className="size-4" /> {s.guests.length ? "Agregar invitado con alimentación especial" : "Primero cargá los invitados"}
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {!closed && (
        <div className="card p-5">
          <button className="btn-gold min-h-14 w-full text-lg" disabled={!s.guests.length} onClick={() => {
            const problem = s.event.hasSpecialDiets == null
              ? "Antes de finalizar, respondé si hay invitados con alimentación especial."
              : s.event.hasSpecialDiets && !dietGuests.length ? "Indicaste que hay invitados con alimentación especial: marcá al menos uno." : "";
            if (problem) { toast("error", problem); dietRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
            setConfirmEnd(true);
          }}>
            {s.event.listStatus === "RECEIVED" ? "Enviar listado actualizado" : "Finalizar listado"}
          </button>
          <p className="mt-2 text-center text-xs text-muted">Recordá verificar los nombres, apellidos{T ? " y las mesas asignadas" : ""} antes de finalizar.</p>
        </div>
      )}

      <BulkAdd open={bulk} onClose={() => setBulk(false)} hasTables={T} onSubmit={async (rows) => {
        const ok = await call(`${base}/guests/bulk`, "POST", { guests: rows });
        if (ok) toast("ok", `Se agregaron ${rows.length} invitados.`);
        else throw new Error("No se pudo guardar");
      }} />
      <Modal open={!!vendor} onClose={() => setVendor(null)} title={vendor?.id ? "Editar proveedor" : "Agregar proveedor"}>
        {vendor && (
          <form className="grid gap-4" onSubmit={async (e) => {
            e.preventDefault();
            if (await call(`${base}/vendors${vendor.id ? `/${vendor.id}` : ""}`, vendor.id ? "PATCH" : "POST", vendor.v)) setVendor(null);
          }}>
            <VendorFields value={vendor.v} onChange={(v) => setVendor({ ...vendor, v })} />
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setVendor(null)}>Cancelar</button><button className="btn-primary">Guardar</button></div>
          </form>
        )}
      </Modal>
      <Modal open={!!diet} onClose={() => setDiet(null)} title="Alimentación especial">
        {diet && (
          <form className="grid gap-4" onSubmit={async (e) => {
            e.preventDefault();
            if (!diet.id) return toast("error", "Elegí un invitado del listado.");
            if (!diet.v.dietTypes.length) return toast("error", "Marcá al menos un tipo de alimentación.");
            if (await call(`${base}/guests/${diet.id}`, "PATCH", diet.v)) setDiet(null);
          }}>
            {(() => {
              const sel = s.guests.find((x) => x.id === diet.id);
              if (sel) return (
                <div className="flex items-center gap-2 rounded-xl bg-cream px-4 py-3">
                  <span className="flex-1"><strong className="font-semibold">{sel.lastName}</strong>, {sel.firstName}</span>
                  {!sel.dietTypes.length && <button type="button" className="btn-ghost btn-sm" onClick={() => setDiet({ ...diet, id: null })}>Cambiar</button>}
                </div>
              );
              return (
                <div className="grid gap-2">
                  <span className="label">Invitado</span>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                    <input className="input pl-9" autoFocus placeholder="Buscar por nombre o apellido" value={dq} onChange={(e) => setDq(e.target.value)} />
                  </div>
                  <p className="text-xs text-muted">{dq ? `Coincidencias: ${dietPick.length}` : `${dietPick.length} invitados para elegir · escribí para filtrar`}</p>
                  <ul className="max-h-72 divide-y divide-line/60 overflow-y-auto rounded-xl border border-line">
                    {dietPick.length === 0 && <li className="px-4 py-3 text-sm text-muted">No hay invitados que coincidan.</li>}
                    {dietPick.map((x) => (
                      <li key={x.id}><button type="button" className="w-full px-4 py-2.5 text-left hover:bg-sand" onClick={() => setDiet({ ...diet, id: x.id })}>
                        <strong className="font-semibold">{x.lastName}</strong>, {x.firstName}
                      </button></li>
                    ))}
                  </ul>
                </div>
              );
            })()}
            <DietFields value={diet.v} onChange={(v) => setDiet({ ...diet, v })} />
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setDiet(null)}>Cancelar</button><button className="btn-primary">Guardar</button></div>
          </form>
        )}
      </Modal>
      <Modal open={confirmEnd} onClose={() => setConfirmEnd(false)} title="Finalizar listado">
        <p className="text-lg">Vas a enviar a Montesion Eventos un listado con <strong>{s.guests.length} invitados</strong> y <strong>{s.vendors.length} proveedores</strong>.</p>
        {dietGuests.length > 0 && <p className="mt-2 text-sm text-muted">{dietGuests.length} con alimentación especial.</p>}
        {T && s.guests.some((x) => x.tableNumber == null) && <p className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">{s.guests.filter((x) => x.tableNumber == null).length} invitados no tienen mesa asignada.</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirmEnd(false)}>Revisar</button>
          <button className="btn-gold" onClick={async () => { if (await call(`${base}/submit`, "POST", {})) { setConfirmEnd(false); setDone(true); window.scrollTo(0, 0); } }}>Enviar al salón</button>
        </div>
      </Modal>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh bg-cream px-3 py-6 sm:py-10">
      <div className="absolute top-3 right-3"><ThemeToggle /></div>
      <div className="mx-auto grid max-w-xl gap-4">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/api/logo" alt="Montesion Eventos" className="logo-img mx-auto h-16 w-auto" />
          <p className="mt-1 text-[11px] tracking-[0.35em] text-muted uppercase">Eventos</p>
        </div>
        {children}
        <div className="pb-4 text-center">
          <p className="text-xs text-muted">Montesion Eventos · Bahía Blanca</p>
          <Credit className="mt-1" />
        </div>
      </div>
    </div>
  );
}
