"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X, Plus, Truck, ImageIcon, AlertTriangle, Sparkles } from "lucide-react";
import { api } from "@/lib/client";
import { Field, Spinner, useToast, cx } from "@/components/ui";
import { fMoney, fQty, parseQty, round2, type ProductVM } from "@/lib/stock";
import type { InvoiceLine, InvoiceMatch } from "@/lib/invoice";

type Row = { key: number; raw: string; description: string; productId: string; qty: string; factor: string; price: string; auto: "alias" | "guess" | null };
type ReadResult = { ocr: boolean; lines: (InvoiceLine & { match: InvoiceMatch | null })[] };

const IVA = 1.21;
const str = (n: number | null | undefined) => (n == null ? "" : fQty(n).replace(/\./g, ""));

/** Achica la foto y la pasa a escala de grises antes de subirla: se lee mejor y pesa mucho menos. */
async function prepareImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || typeof createImageBitmap !== "function") return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.filter = "grayscale(1) contrast(1.25)";
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("canvas"))), "image/jpeg", 0.9));
  } catch {
    return file;
  }
}

export function InvoiceImport({ products, onDone, onCancel }: { products: ProductVM[]; onDone: () => Promise<void>; onCancel: () => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [plusIva, setPlusIva] = useState(false);
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(1);
  const byId = new Map(products.map((p) => [p.id, p]));

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const read = async (file: File) => {
    setReading(true);
    try {
      const form = new FormData();
      const blob = await prepareImage(file);
      form.append("file", blob, blob === file ? file.name : "factura.jpg");
      const r = await api<ReadResult>("/api/stock/invoice", { form });
      if (preview) URL.revokeObjectURL(preview);
      setPreview(file.type.startsWith("image/") ? URL.createObjectURL(file) : null);
      setRows(r.lines.map((l) => ({
        key: nextKey.current++, raw: l.raw, description: l.description,
        productId: l.match?.productId ?? "", qty: str(l.quantity), factor: str(l.match?.factor ?? 1), price: str(l.unitPrice),
        auto: l.match ? (l.match.byAlias ? "alias" : "guess") : null,
      })));
      setNotes((n) => n || `Factura ${file.name}`.slice(0, 120));
      setTried(false);
      if (!r.lines.length) toast("info", "No se encontraron renglones con cantidad y precio. Probá con una foto más derecha y con buena luz, o agregalos a mano.");
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  };

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: number) => setRows((rs) => rs && rs.filter((r) => r.key !== key));
  const addRow = () => setRows((rs) => [...(rs ?? []), { key: nextKey.current++, raw: "", description: "", productId: "", qty: "1", factor: "1", price: "", auto: null }]);

  // Lo que entra al Rancho por renglón: cantidad facturada × unidades por bulto; costo = precio ÷ unidades por bulto.
  const calc = (r: Row) => {
    const q = parseQty(r.qty) ?? 0, f = parseQty(r.factor) || 1, price = parseQty(r.price);
    const units = round2(q * f);
    const unitCost = price == null ? null : round2((price * (plusIva ? IVA : 1)) / f);
    return { units, unitCost, subtotal: unitCost == null ? null : round2(units * unitCost) };
  };

  const confirm = async () => {
    if (!rows) return;
    setTried(true);
    const missing = rows.filter((r) => !r.productId);
    if (missing.length) return toast("error", `Elegí el producto de ${missing.length === 1 ? "1 renglón" : `${missing.length} renglones`} o quitalos.`);
    const bad = rows.find((r) => calc(r).units <= 0);
    if (bad) return toast("error", "Hay un renglón sin cantidad.");
    // Si un producto aparece en varios renglones, se suman (con el costo promedio).
    const merged = new Map<string, { quantity: number; cost: number; costed: number }>();
    for (const r of rows) {
      const { units, unitCost } = calc(r);
      const m = merged.get(r.productId) ?? { quantity: 0, cost: 0, costed: 0 };
      m.quantity = round2(m.quantity + units);
      if (unitCost != null) { m.cost += unitCost * units; m.costed += units; }
      merged.set(r.productId, m);
    }
    const lines = [...merged].map(([productId, m]) => ({ productId, quantity: m.quantity, unitCost: m.costed ? round2(m.cost / m.costed) : null }));
    const aliases = rows.filter((r) => r.description.trim().length >= 3).map((r) => ({ text: r.description, productId: r.productId, factor: parseQty(r.factor) || 1 }));
    setBusy(true);
    try {
      await api("/api/stock/operations", { body: { type: "PURCHASE", notes, lines, aliases } });
      toast("ok", "Ingreso registrado en el Rancho.");
      await onDone();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const total = rows?.reduce((a, r) => a + (calc(r).subtotal ?? 0), 0) ?? 0;

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start gap-3 border-b border-line p-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-semibold">Ingreso desde la factura</h2>
          <p className="text-muted">Sacale una foto a la factura o subí el PDF. Se completa sola; revisá cada renglón, quitá lo que no corresponda y confirmá. La factura se lee en el propio servidor.</p>
        </div>
        <button className="btn-ghost btn-sm" onClick={onCancel}>Cargar a mano</button>
      </div>
      <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />

      {!rows ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <button className="btn-gold min-h-14 px-6 text-base" onClick={() => input.current?.click()} disabled={reading}>
            {reading ? <Spinner /> : <Camera className="size-5" />} {reading ? "Leyendo la factura…" : "Sacar foto o elegir archivo"}
          </button>
          <p className="max-w-md text-sm text-muted">Para que se lea bien: la factura apoyada en una mesa, derecha, entera en la foto y con buena luz. Si la factura es electrónica, el PDF se lee perfecto.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-line bg-cream/60 px-5 py-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--color-gold)]" checked={plusIva} onChange={(e) => setPlusIva(e.target.checked)} /> Los precios no incluyen IVA (sumar 21%)</label>
            <span className="flex-1" />
            {preview && <button className="btn-ghost btn-sm" onClick={() => setShowPreview((v) => !v)}><ImageIcon className="size-4" /> {showPreview ? "Ocultar foto" : "Ver foto"}</button>}
            <button className="btn-outline btn-sm" onClick={() => input.current?.click()} disabled={reading}>{reading ? <Spinner className="size-4" /> : <Camera className="size-4" />} Otra factura</button>
          </div>
          {showPreview && preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Factura" className="max-h-[70vh] w-full border-b border-line bg-ink/5 object-contain" />
          )}
          <div className="divide-y divide-line">
            {rows.map((r) => {
              const p = byId.get(r.productId);
              const { units, unitCost, subtotal } = calc(r);
              return (
                <div key={r.key} className={cx("grid gap-3 px-5 py-4", tried && !r.productId && "bg-bad-soft/40")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <input className="input min-h-9 font-medium" value={r.description} placeholder="Descripción" aria-label="Descripción en la factura" onChange={(e) => update(r.key, { description: e.target.value })} />
                    {r.raw && <div className="mt-1 truncate text-xs text-muted" title={r.raw}>Leído: {r.raw}</div>}
                  </div>
                  <div className="min-w-0">
                    <select className={cx("input min-h-9", !r.productId && "text-muted")} value={r.productId} aria-label="Producto" onChange={(e) => update(r.key, { productId: e.target.value, auto: null })}>
                      <option value="">— Elegí el producto —</option>
                      {products.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                    <div className="mt-1 flex items-center gap-1 text-xs text-muted">
                      {r.auto === "alias" && <><Sparkles className="size-3 text-gold" /> Reconocido de facturas anteriores</>}
                      {r.auto === "guess" && <>Sugerido por el nombre: revisalo</>}
                      {!r.productId && <><AlertTriangle className="size-3 text-warn" /> Sin asociar: elegilo o quitá el renglón</>}
                    </div>
                  </div>
                  </div>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex flex-col text-xs text-muted">Cantidad<input className={cx("input mt-0.5 min-h-9 w-20 text-center tabular-nums", !(parseQty(r.qty) ?? 0) && "border-warn ring-3 ring-warn-soft")} inputMode="decimal" value={r.qty} placeholder="?" onChange={(e) => update(r.key, { qty: e.target.value.replace(/[^\d.,]/g, "") })} /></label>
                    <label className="flex flex-col text-xs text-muted">× unid. por bulto<input className="input mt-0.5 min-h-9 w-20 text-center tabular-nums" inputMode="decimal" value={r.factor} onChange={(e) => update(r.key, { factor: e.target.value.replace(/[^\d.,]/g, "") })} /></label>
                    <label className="flex flex-col text-xs text-muted">Precio unitario<input className="input mt-0.5 min-h-9 w-28 text-center tabular-nums" inputMode="decimal" value={r.price} placeholder={p?.unitCost ? str(p.unitCost) : ""} onChange={(e) => update(r.key, { price: e.target.value.replace(/[^\d.,]/g, "") })} /></label>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right text-sm">
                      <div className="font-medium">Entran {fQty(units)} {p?.unit ?? ""}</div>
                      <div className="text-xs text-muted">{unitCost != null ? `${fMoney(unitCost)} c/u · ${fMoney(subtotal)}` : "costo sin cambios"}</div>
                    </div>
                    <button className="btn-ghost btn-sm text-bad" onClick={() => remove(r.key)} aria-label="Quitar renglón" title="Quitar renglón"><X className="size-5" /></button>
                  </div>
                  </div>
                </div>
              );
            })}
            {!rows.length && <p className="px-5 py-6 text-center text-muted">No quedó ningún renglón.</p>}
          </div>
          <div className="border-t border-line px-5 py-3">
            <button className="btn-ghost btn-sm" onClick={addRow}><Plus className="size-4" /> Agregar renglón</button>
          </div>
          <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label="Proveedor / remito (opcional)">
              <input className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <div className="flex items-center gap-4">
              <div className="text-right"><div className="text-xs text-muted">{rows.length} renglón{rows.length === 1 ? "" : "es"}</div><div className="font-serif text-2xl font-semibold">{fMoney(total)}</div></div>
              <button className="btn-gold" onClick={confirm} disabled={busy || !rows.length}>{busy ? <Spinner /> : <Truck className="size-4" />} Confirmar ingreso</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
