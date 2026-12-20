// Lectura de facturas de compra: convierte el texto (de un PDF o del OCR de una foto)
// en renglones con descripción, cantidad y precio, y los asocia a los productos cargados.
// Sin dependencias del servidor, así se puede probar suelto.

import { round2 } from "./stock";

export type InvoiceLine = {
  raw: string;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  total: number | null;
};

export type InvoiceMatch = { productId: string; score: number; factor: number; byAlias: boolean };

/** Normaliza para comparar nombres: sin tildes, minúsculas, "2,25 L" → "2.25l". */
export function normText(s: string) {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bs\/\s*/g, "sin ")
    .replace(/\bc\/\s*/g, "con ")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/(\d)\s+(cc|ml|l|lt|lts|ltr|kg|gr|g)\b/g, "$1$2")
    .replace(/[^a-z0-9.ñ\s]/g, " ")
    .replace(/\b(lts?|ltr)\b/g, "l")
    .replace(/(\d)(lts?|ltr)\b/g, "$1l")
    .replace(/(\d)cc\b/g, "$1ml")
    .replace(/\b(\d+(?:\.\d+)?)l\b/g, (_m, v: string) => (Number(v) < 1 ? `${Math.round(Number(v) * 1000)}ml` : `${v}l`))
    .replace(/\s+/g, " ")
    .trim();
}

const SKIP = /\b(sub\s*total|total|iva|i\.v\.a|cae|cuit|c\.u\.i\.t|fecha|vto|vencimiento|ingresos brutos|percep|retenci|condici[oó]n|domicilio|tel[eé]fono|factura|remito|p[aá]gina|importe|neto gravado|bonif\.? general|saldo|son pesos|cliente|raz[oó]n social|punto de venta|comprob|transporte|observaci)/i;

/** Interpreta un número escrito en formato argentino o con punto decimal. */
export function parseNumber(tok: string): number | null {
  const t = tok.replace(/^\$/, "").replace(/[$)]+$/, "").replace(/^\(/, "");
  if (!/^-?\d[\d.,]*$/.test(t)) return null;
  let s = t;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  else if ((s.match(/\./g) || []).length > 1) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.02);

/** Un renglón de la factura → descripción, cantidad, precio unitario y subtotal. */
export function parseLine(raw: string): InvoiceLine | null {
  const line = raw.replace(/[|\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  if (line.length < 4 || SKIP.test(line)) return null;
  const tokens = line.split(" ");
  const nums = tokens.map((t, i) => ({ i, v: parseNumber(t) })).filter((x): x is { i: number; v: number } => x.v != null);
  const letters = tokens.filter((t) => /[a-záéíóúñ]{2,}/i.test(t));
  if (!letters.length || !nums.length) return null;

  // Buscar cantidad × precio ≈ subtotal entre los números del renglón.
  let best: { q: (typeof nums)[number]; p: (typeof nums)[number]; t: (typeof nums)[number] } | null = null;
  for (const t of nums) {
    if (t.v <= 0) continue;
    for (const q of nums) {
      if (q === t || q.v <= 0 || q.v > 10000 || !Number.isInteger(round2(q.v * 4) / 4)) continue;
      for (const p of nums) {
        if (p === t || p === q || p.v <= 0) continue;
        if (t.i < p.i) continue; // el subtotal va después del precio
        if (close(q.v * p.v, t.v)) {
          const score = (Number.isInteger(q.v) ? 2 : 0) + (t.i === nums[nums.length - 1].i ? 1 : 0);
          const prev = best ? (Number.isInteger(best.q.v) ? 2 : 0) + (best.t.i === nums[nums.length - 1].i ? 1 : 0) : -1;
          if (score > prev) best = { q, p, t };
        }
      }
    }
  }

  const used = new Set<number>();
  let quantity: number | null = null, unitPrice: number | null = null, total: number | null = null;
  if (best) {
    quantity = best.q.v; unitPrice = round2(best.p.v); total = round2(best.t.v);
    used.add(best.q.i).add(best.p.i).add(best.t.i);
  } else {
    // El OCR suele perder la cantidad (columna angosta): se deduce de subtotal ÷ precio.
    const firstLetter = tokens.findIndex((t) => /[a-z]{2,}/i.test(t));
    const lastLetter = tokens.length - 1 - [...tokens].reverse().findIndex((t) => /[a-z]{2,}/i.test(t));
    const after = nums.filter((x) => x.i > lastLetter);
    if (after.length >= 2) {
      const pr = after[after.length - 2], tt = after[after.length - 1];
      unitPrice = round2(pr.v); total = round2(tt.v);
      used.add(pr.i).add(tt.i);
      const ratio = pr.v > 0 ? tt.v / pr.v : 0;
      if (ratio >= 0.25 && ratio <= 10000 && Math.abs(ratio * 4 - Math.round(ratio * 4)) < 0.02) quantity = Math.round(ratio * 4) / 4;
    }
    if (quantity == null) {
      // Si no, la cantidad suele ser el primer entero chico fuera de la descripción.
      const isCode = (x: { i: number }) => /^0\d/.test(tokens[x.i]) || (x.i === 0 && tokens[x.i].length >= 3);
      const q = nums.find((x) => !used.has(x.i) && !isCode(x) && (x.i < firstLetter || x.i > lastLetter) && Number.isInteger(x.v) && x.v > 0 && x.v <= 1000);
      if (q) { quantity = q.v; used.add(q.i); }
    }
  }

  // Descripción: el texto del renglón sin los números usados ni el código del principio.
  const desc = tokens
    .filter((t, i) => !used.has(i))
    .filter((t, i, arr) => !(i === 0 && arr.length > 1 && /^[\w-]*\d[\w-]*$/.test(t) && (!/[a-z]{2,}/i.test(t) || t.length <= 6)))
    .filter((t, i, arr) => {
      // Quitar números sueltos que quedaron al final (bonificaciones, alícuotas, importes)
      const tail = arr.slice(i).every((x) => parseNumber(x.replace(/%$/, "")) != null || x === "%");
      return !tail;
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  // Basura típica del OCR: minúsculas sueltas al final de una descripción en mayúsculas ("… 500CC fas").
  const desc2 = /[A-Z]{3}/.test(desc) ? desc.replace(/(\s+[a-z]{1,3})+$/, "") : desc;
  if (!/[a-z]{3,}/i.test(desc2)) return null;
  if (quantity == null && unitPrice == null) return null;
  return { raw: line, description: desc2.slice(0, 120), quantity, unitPrice, total };
}

export function parseInvoiceText(text: string): InvoiceLine[] {
  return text
    .split(/\r?\n/)
    .map(parseLine)
    .filter((l): l is InvoiceLine => l != null)
    .slice(0, 200);
}

// --- Asociación con productos ---

const tokensOf = (s: string) => normText(s).split(" ").filter((t) => t.length > 1 || /\d/.test(t));
function bigrams(s: string) {
  const t = normText(s).replace(/\s/g, "");
  const out = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  return out;
}

/** Parecido entre la descripción de la factura y el nombre del producto (0 a 1). */
export function similarity(a: string, b: string) {
  const ta = new Set(tokensOf(a)), tb = new Set(tokensOf(b));
  if (!ta.size || !tb.size) return 0;
  let common = 0;
  for (const t of tb) if ([...ta].some((x) => x === t || (t.length >= 4 && (x.startsWith(t) || t.startsWith(x))))) common++;
  const tokenScore = common / tb.size;
  const ba = bigrams(a), bb = bigrams(b);
  let inter = 0;
  for (const g of bb) if (ba.has(g)) inter++;
  const dice = (2 * inter) / (ba.size + bb.size || 1);
  // Si la medida (2.25l, 750ml…) del producto no aparece en la factura, baja el puntaje.
  const sizes = [...tb].filter((t) => /^\d+(\.\d+)?(cc|ml|l|kg|gr|g)$/.test(t));
  const sizePenalty = sizes.length && !sizes.some((s) => ta.has(s)) ? 0.6 : 1;
  return round2((tokenScore * 0.6 + dice * 0.4) * sizePenalty);
}

export function matchProduct(
  description: string,
  products: { id: string; name: string }[],
  aliases: Map<string, { productId: string; factor: number }>,
): InvoiceMatch | null {
  const alias = aliases.get(normText(description));
  if (alias && products.some((p) => p.id === alias.productId)) return { productId: alias.productId, score: 1, factor: alias.factor, byAlias: true };
  let best: InvoiceMatch | null = null;
  for (const p of products) {
    const score = similarity(description, p.name);
    if (score >= 0.45 && (!best || score > best.score)) best = { productId: p.id, score, factor: 1, byAlias: false };
  }
  return best;
}
