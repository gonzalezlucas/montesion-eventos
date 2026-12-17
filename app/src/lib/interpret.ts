// Interpretación de tablas importadas (se usa en el servidor y en el navegador).
import { normalize } from "./text";

export type Mapping = {
  headerRow: number | null; // índice de la fila de encabezados o null
  first: number | null; // columna Nombre
  last: number | null; // columna Apellido
  full: number | null; // columna con nombre completo
  table: number | null; // columna Mesa
  fullOrder: "auto" | "first-last" | "last-first";
};

export type ParsedRow = {
  firstName: string;
  lastName: string;
  tableNumber: number | null;
  source: string; // texto original
  issue?: string; // motivo para revisar
};

const H_FIRST = /^(nombres?|first ?name|nombre de pila)$/;
const H_LAST = /^(apellidos?|last ?name)$/;
const H_FULL = /^(invitados?|nombre y apellido|apellido y nombres?|nombre completo|nombres? y apellidos?|apellidos? y nombres?|persona|listado|asistentes?)$/;
const H_TABLE = /^(mesa|mesas|n mesa|nro mesa|numero de mesa|nº mesa|n° mesa|table)$/;
const TABLE_MARKER = /^\s*(?:mesa|table)\s*(?:n[°ºo.]?\s*)?(\d{1,3})\b\s*[:.\-–]?\s*(.*)$/i;

export function detectMapping(rows: string[][]): Mapping {
  const m: Mapping = { headerRow: null, first: null, last: null, full: null, table: null, fullOrder: "auto" };
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const cells = rows[r].map((c) => (/\d/.test(c) ? "" : normalize(c).replace(/[^a-z ]/g, "").trim()));
    let hits = 0;
    cells.forEach((c, i) => {
      if (H_FIRST.test(c) && m.first == null) (m.first = i), hits++;
      else if (H_LAST.test(c) && m.last == null) (m.last = i), hits++;
      else if (H_FULL.test(c) && m.full == null) {
        m.full = i;
        hits++;
        if (/^apellidos? y nombres?$/.test(c)) m.fullOrder = "last-first";
        if (/^nombres? y apellidos?$|^nombre y apellido$/.test(c)) m.fullOrder = "first-last";
      } else if (H_TABLE.test(c) && m.table == null) (m.table = i), hits++;
    });
    if (hits > 0) {
      m.headerRow = r;
      if (m.first != null && m.last != null) m.full = null;
      return m;
    }
    m.first = m.last = m.full = m.table = null;
  }
  // Sin encabezados: inferir por contenido
  const width = Math.max(0, ...rows.map((r) => r.length));
  const textCols: number[] = [];
  for (let c = 0; c < width; c++) {
    const vals = rows.map((r) => (r[c] || "").trim()).filter(Boolean);
    if (!vals.length) continue;
    const numeric = vals.filter((v) => /^\d{1,3}$/.test(v)).length;
    if (numeric / vals.length > 0.7) {
      if (m.table == null && textCols.length > 0) m.table = c;
      continue;
    }
    textCols.push(c);
  }
  if (textCols.length >= 2) {
    m.last = textCols[0];
    m.first = textCols[1];
  } else if (textCols.length === 1) {
    m.full = textCols[0];
  }
  return m;
}

function stripBullet(s: string) {
  return s.replace(/^\s*(?:[-•*·▪●◦]|\d{1,4}\s*[.)\-–]|\(\d{1,4}\))\s*/, "").trim();
}

export function splitFullName(raw: string, order: Mapping["fullOrder"]): { firstName: string; lastName: string } {
  const s = stripBullet(raw).replace(/\s+/g, " ").trim();
  if (s.includes(",")) {
    const [last, ...rest] = s.split(",");
    return { lastName: last.trim(), firstName: rest.join(" ").trim() };
  }
  const parts = s.split(" ").filter(Boolean);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  // Apellidos en mayúsculas: "GONZÁLEZ Martín"
  const upper = parts.filter((p) => p.length > 1 && p === p.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(p));
  if (upper.length && upper.length < parts.length) {
    return {
      lastName: upper.join(" "),
      firstName: parts.filter((p) => !upper.includes(p)).join(" "),
    };
  }
  if (order === "last-first") return { lastName: parts[0], firstName: parts.slice(1).join(" ") };
  // Por defecto: Nombre(s) Apellido — el último término es el apellido
  // (si hay partícula "de/del/la" antes, se incluye en el apellido)
  let idx = parts.length - 1;
  while (idx > 1 && /^(de|del|la|las|los|da|van|von|di)$/i.test(parts[idx - 1])) idx--;
  return { firstName: parts.slice(0, idx).join(" "), lastName: parts.slice(idx).join(" ") };
}

function parseTable(v: string): number | null {
  const m = String(v || "").match(/(\d{1,3})/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 999 ? n : null;
}

const NOISE = /^(total|subtotal|invitados?|listado|lista de invitados|mesa principal|página|pagina|page)\b/i;

export function applyMapping(rows: string[][], m: Mapping): ParsedRow[] {
  const out: ParsedRow[] = [];
  let currentTable: number | null = null;
  const headerSig = m.headerRow != null ? normalize((rows[m.headerRow] || []).join(" ")) : null;
  rows.forEach((row, r) => {
    if (m.headerRow != null && r === m.headerRow) return;
    const cells = row.map((c) => String(c ?? "").trim());
    const joined = cells.filter(Boolean).join(" ");
    if (!joined) return;
    if (headerSig && normalize(joined) === headerSig) return; // encabezado repetido
    if (m.headerRow != null && r < m.headerRow) {
      const mk = joined.match(TABLE_MARKER);
      if (mk) currentTable = Number(mk[1]);
      return;
    }

    // Documentos organizados por mesas: "Mesa 3" como título de sección
    const marker = joined.match(TABLE_MARKER);
    if (marker && cells.filter(Boolean).length <= 2) {
      currentTable = Number(marker[1]);
      const restText = stripBullet(marker[2] || "");
      if (!restText || /^\(?\d+\s*(personas|invitados|lugares)?\)?$/i.test(restText)) return;
      // "Mesa 3: Juan Pérez, Ana Gómez" → varias personas en la misma línea
      for (const piece of restText.split(/\s*[;/]\s*|\s+-\s+/).filter(Boolean)) {
        const { firstName, lastName } = splitFullName(piece, m.fullOrder);
        out.push(finish({ firstName, lastName, tableNumber: currentTable, source: joined }));
      }
      return;
    }
    if (NOISE.test(joined) && cells.filter(Boolean).length === 1 && joined.split(" ").length <= 3 && !/,/.test(joined)) return;

    let firstName = "", lastName = "";
    if (m.first != null || m.last != null) {
      firstName = m.first != null ? cells[m.first] || "" : "";
      lastName = m.last != null ? cells[m.last] || "" : "";
      if (!firstName && !lastName) return;
    } else {
      const fullCell = m.full != null ? cells[m.full] : cells.find((c) => c && !/^\d{1,3}$/.test(c)) || "";
      if (!fullCell) return;
      ({ firstName, lastName } = splitFullName(fullCell, m.fullOrder));
    }
    let tableNumber = m.table != null ? parseTable(cells[m.table]) : null;
    if (tableNumber == null) tableNumber = currentTable;
    out.push(finish({ firstName: stripBullet(firstName), lastName: stripBullet(lastName), tableNumber, source: joined }));
  });
  return out;
}

function finish(r: ParsedRow): ParsedRow {
  const clean = (s: string) => s.replace(/[^\p{L}\s'’.\-]/gu, " ").replace(/\s+/g, " ").trim();
  const firstName = clean(r.firstName);
  const lastName = clean(r.lastName);
  let issue: string | undefined;
  if (!firstName || !lastName) issue = !lastName ? "Falta el apellido" : "Falta el nombre";
  else if (firstName.length > 40 || lastName.length > 40) issue = "Texto demasiado largo";
  else if (/\d/.test(r.firstName + r.lastName)) issue = "Contiene números";
  return { ...r, firstName, lastName, issue };
}

export function dupKey(lastName: string, firstName: string) {
  return normalize(`${lastName} ${firstName}`);
}
