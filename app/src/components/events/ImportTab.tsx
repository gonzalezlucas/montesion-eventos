"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UploadCloud, FileSpreadsheet, Download, Undo2, CheckCircle2, AlertTriangle, Copy, ScanText } from "lucide-react";
import { api, fDateTime } from "@/lib/client";
import { applyMapping, dupKey, type Mapping, type ParsedRow } from "@/lib/interpret";
import { Spinner, useToast, confirmDialog, cx } from "@/components/ui";
import type { EventVM } from "./types";

type Analysis = { fileName: string; kind: string; ocr: boolean; rows: string[][]; mapping: Mapping; existingKeys: string[] };
type Row = ParsedRow & { include: boolean };
type Batch = { id: string; fileName: string; createdAt: string; importedCount: number; detectedCount: number; undoneAt: string | null; createdBy: { name: string } | null; checkedIn: number };

export function ImportTab({ event, onChange }: { event: EventVM; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [a, setA] = useState<Analysis | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const T = event.hasTables;

  const loadBatches = useCallback(() => api<Batch[]>(`/api/events/${event.id}/import`).then(setBatches).catch(() => {}), [event.id]);
  useEffect(() => { loadBatches(); }, [loadBatches]);

  const analyze = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) return toast("error", "El archivo supera el máximo de 10 MB.");
    setBusy(true);
    setA(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api<Analysis>(`/api/events/${event.id}/import`, { form: fd });
      setA(r);
      setMapping(r.mapping);
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!a || !mapping) return;
    setRows(applyMapping(a.rows, mapping).map((r) => ({ ...r, tableNumber: T ? r.tableNumber : null, include: true })));
  }, [a, mapping, T]);

  const existing = useMemo(() => new Set(a?.existingKeys || []), [a]);
  const status = useMemo(() => {
    const seen = new Map<string, number>();
    return rows.map((r, i) => {
      const k = dupKey(r.lastName, r.firstName);
      const firstIdx = seen.get(k);
      if (firstIdx === undefined) seen.set(k, i);
      if (!r.firstName || !r.lastName || r.issue) return "review" as const;
      if (existing.has(k)) return "dup-existing" as const;
      if (firstIdx !== undefined) return "dup-file" as const;
      return "ok" as const;
    });
  }, [rows, existing]);

  // Por defecto se excluyen duplicados exactos; el organizador puede incluirlos.
  useEffect(() => {
    setRows((rs) => rs.map((r, i) => ({ ...r, include: status[i] === "ok" || status[i] === "review" ? r.include : false })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.join(",")]);

  const counts = {
    ok: status.filter((s) => s === "ok").length,
    dup: status.filter((s) => s.startsWith("dup")).length,
    review: status.filter((s) => s === "review").length,
  };
  const toImport = rows.filter((r) => r.include && (r.firstName || r.lastName));

  const confirm = async () => {
    if (!a) return;
    const incomplete = toImport.filter((r) => !r.firstName || !r.lastName).length;
    if (incomplete && !confirmDialog(`${incomplete} registro(s) incluidos tienen el nombre o el apellido vacío. ¿Importar igual?`)) return;
    if (!confirmDialog(`Se agregarán ${toImport.length} invitados al evento. Los invitados existentes no se modifican. ¿Confirmar importación?`)) return;
    setBusy(true);
    try {
      const r = await api<{ imported: number }>(`/api/events/${event.id}/import/confirm`, {
        body: { fileName: a.fileName, fileType: a.kind, detectedCount: rows.length, rows: toImport.map(({ firstName, lastName, tableNumber }) => ({ firstName, lastName, tableNumber })) },
      });
      toast("ok", `Se importaron ${r.imported} invitados.`);
      setA(null);
      setRows([]);
      await loadBatches();
      onChange();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const undo = async (b: Batch) => {
    if (!confirmDialog(`¿Deshacer la importación de «${b.fileName}»? Se eliminarán los ${b.importedCount} invitados que se agregaron.`)) return;
    try {
      const r = await api<{ removed: number }>(`/api/events/${event.id}/import/${b.id}/undo`, { body: {} });
      toast("ok", `Importación deshecha: ${r.removed} invitados eliminados.`);
      await loadBatches();
      onChange();
    } catch (e) {
      toast("error", (e as Error).message);
    }
  };

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch, issue: undefined } : r)));
  const width = a ? Math.max(0, ...a.rows.slice(0, 50).map((r) => r.length)) : 0;
  const colOpts = Array.from({ length: width }, (_, i) => ({ i, sample: a?.rows.slice(mapping?.headerRow != null ? mapping.headerRow : 0, (mapping?.headerRow ?? 0) + 1)[0]?.[i] || `Columna ${i + 1}` }));
  const setCol = (k: "first" | "last" | "full" | "table", v: string) => setMapping((m) => m && { ...m, [k]: v === "" ? null : Number(v) });

  return (
    <div className="grid gap-5">
      {!a && (
        <section className="card p-5 sm:p-6">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) analyze(f); }}
            onClick={() => input.current?.click()}
            className={cx("flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition", drag ? "border-gold bg-gold-soft" : "border-line hover:border-gold-light hover:bg-cream")}
          >
            {busy ? <Spinner className="size-10 text-gold" /> : <UploadCloud className="size-10 text-gold-light" strokeWidth={1.4} />}
            <div className="mt-3 font-serif text-2xl font-semibold">{busy ? "Analizando archivo…" : "Seleccioná o arrastrá un archivo"}</div>
            <p className="mt-1 text-sm text-muted">Excel (.xlsx, .xls), CSV, Word (.docx) o PDF · hasta 10 MB. Los PDF escaneados se leen con OCR en el propio servidor.</p>
            <input ref={input} type="file" hidden accept=".xlsx,.xls,.csv,.docx,.pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) analyze(f); e.target.value = ""; }} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">
            <FileSpreadsheet className="size-4 text-ok" /> ¿Querés un formato recomendado?
            <a className="text-gold hover:underline" href="/api/import/template"><Download className="mr-1 inline size-3.5" />Descargar plantilla Excel</a>
          </div>
        </section>
      )}

      {a && mapping && (
        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-3">
            <div className="mr-auto">
              <h2 className="text-2xl font-semibold">{a.fileName}</h2>
              <p className="text-muted">{rows.length} registros detectados · {a.kind.toUpperCase()}{a.ocr && <span className="ml-2 inline-flex items-center gap-1 text-warn"><ScanText className="size-4" />Leído con OCR: revisá con atención</span>}</p>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => { setA(null); setRows([]); }}>Cancelar</button>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-ok-soft px-3 py-2 text-ok"><div className="font-serif text-2xl font-semibold">{counts.ok}</div><div className="text-xs">Registros correctos</div></div>
            <div className="rounded-xl bg-warn-soft px-3 py-2 text-warn"><div className="font-serif text-2xl font-semibold">{counts.dup}</div><div className="text-xs">Posibles duplicados</div></div>
            <div className="rounded-xl bg-bad-soft px-3 py-2 text-bad"><div className="font-serif text-2xl font-semibold">{counts.review}</div><div className="text-xs">Registros para revisar</div></div>
          </div>
          {rows.length === 0 && <p className="mt-4 flex gap-2 rounded-xl bg-warn-soft px-4 py-3 text-warn"><AlertTriangle className="mt-0.5 size-4 shrink-0" />No se pudieron identificar invitados. Probá asignar las columnas manualmente o cargalos a mano.</p>}

          <details className="mt-4 rounded-xl border border-line p-4" open={rows.length === 0 || counts.review > rows.length / 3}>
            <summary className="cursor-pointer font-medium">Asignar columnas</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <label className="text-sm">Fila de encabezados
                <select className="input mt-1" value={mapping.headerRow ?? ""} onChange={(e) => setMapping({ ...mapping, headerRow: e.target.value === "" ? null : Number(e.target.value) })}>
                  <option value="">Sin encabezados</option>
                  {a.rows.slice(0, 10).map((r, i) => <option key={i} value={i}>Fila {i + 1}: {r.join(" · ").slice(0, 30)}</option>)}
                </select>
              </label>
              {(["last", "first", "full", ...(T ? ["table" as const] : [])] as ("last" | "first" | "full" | "table")[]).map((k) => (
                <label key={k} className="text-sm">{{ last: "Apellido", first: "Nombre", full: "Nombre completo", table: "Mesa" }[k]}
                  <select className="input mt-1" value={mapping[k] ?? ""} onChange={(e) => setCol(k, e.target.value)}>
                    <option value="">—</option>
                    {colOpts.map((c) => <option key={c.i} value={c.i}>{c.sample.slice(0, 24)}</option>)}
                  </select>
                </label>
              ))}
              <label className="text-sm">Orden del nombre completo
                <select className="input mt-1" value={mapping.fullOrder} onChange={(e) => setMapping({ ...mapping, fullOrder: e.target.value as Mapping["fullOrder"] })}>
                  <option value="auto">Automático</option>
                  <option value="first-last">Nombre Apellido</option>
                  <option value="last-first">Apellido Nombre</option>
                </select>
              </label>
            </div>
          </details>

          {rows.length > 0 && (
            <div className="mt-4 max-h-[60vh] overflow-auto rounded-xl border border-line">
              <table className="table-base text-sm">
                <thead className="sticky top-0 bg-surface">
                  <tr><th className="w-10"></th><th>Apellido</th><th>Nombre</th>{T && <th className="w-24">Mesa</th>}<th>Estado</th></tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={cx(!r.include && "opacity-50", status[i] === "review" && "bg-bad-soft/40", status[i].startsWith("dup") && "bg-warn-soft/40")}>
                      <td><input type="checkbox" className="size-4 accent-[#a8834d]" checked={r.include} onChange={(e) => update(i, { include: e.target.checked })} aria-label="Incluir" /></td>
                      <td><input className="input min-h-9 px-2 text-sm" value={r.lastName} onChange={(e) => update(i, { lastName: e.target.value })} /></td>
                      <td><input className="input min-h-9 px-2 text-sm" value={r.firstName} onChange={(e) => update(i, { firstName: e.target.value })} /></td>
                      {T && <td><input className="input min-h-9 px-2 text-sm" type="number" min={1} value={r.tableNumber ?? ""} onChange={(e) => update(i, { tableNumber: e.target.value ? Number(e.target.value) : null })} /></td>}
                      <td className="text-xs whitespace-nowrap">
                        {status[i] === "ok" && <span className="inline-flex items-center gap-1 text-ok"><CheckCircle2 className="size-3.5" />Correcto</span>}
                        {status[i] === "dup-existing" && <span className="inline-flex items-center gap-1 text-warn"><Copy className="size-3.5" />Ya existe en el evento</span>}
                        {status[i] === "dup-file" && <span className="inline-flex items-center gap-1 text-warn"><Copy className="size-3.5" />Repetido en el archivo</span>}
                        {status[i] === "review" && <span className="inline-flex items-center gap-1 text-bad" title={r.source}><AlertTriangle className="size-3.5" />{r.issue || "Revisar"}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-sm text-muted">Los invitados existentes no se eliminan ni se sobrescriben.</span>
            <button className="btn-primary" disabled={busy || !toImport.length} onClick={confirm}>{busy ? <Spinner /> : `Importar ${toImport.length} invitados`}</button>
          </div>
        </section>
      )}

      <section className="card">
        <h3 className="border-b border-line px-5 py-3 text-xl font-semibold">Importaciones anteriores</h3>
        {batches.length === 0 ? <p className="px-5 py-6 text-sm text-muted">Todavía no se importaron archivos.</p> : (
          <ul className="divide-y divide-line/60">
            {batches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="mr-auto">
                  <div className="font-medium">{b.fileName}</div>
                  <div className="text-sm text-muted">{fDateTime(b.createdAt)} · {b.createdBy?.name ?? "—"} · {b.importedCount} de {b.detectedCount} registros importados</div>
                </div>
                {b.undoneAt ? <span className="badge bg-sand text-muted">Deshecha</span> : b.checkedIn > 0 ? (
                  <span className="text-xs text-muted">No se puede deshacer: {b.checkedIn} ya ingresaron</span>
                ) : (
                  <button className="btn-outline btn-sm" onClick={() => undo(b)}><Undo2 className="size-4" /> Deshacer</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
