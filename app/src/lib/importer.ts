import "server-only";
import ExcelJS from "exceljs";
import mammoth from "mammoth";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { HttpError } from "./auth";

const run = promisify(execFile);
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_OCR_PAGES = 25;

export type FileKind = "xlsx" | "xls" | "csv" | "docx" | "pdf";

export function detectKind(name: string, buf: Buffer): FileKind {
  const ext = path.extname(name).toLowerCase().replace(".", "");
  const magic = buf.subarray(0, 8);
  const isZip = magic[0] === 0x50 && magic[1] === 0x4b;
  const isOle = magic.toString("hex") === "d0cf11e0a1b11ae1";
  const isPdf = magic.subarray(0, 5).toString() === "%PDF-";
  if (ext === "xlsx" && isZip) return "xlsx";
  if (ext === "docx" && isZip) return "docx";
  if (ext === "xls" && (isOle || isZip)) return "xls";
  if (ext === "pdf" && isPdf) return "pdf";
  if (ext === "csv" || ext === "txt") return "csv";
  throw new HttpError(400, "Formato no admitido o archivo dañado. Usá Excel (.xlsx, .xls), CSV, Word (.docx) o PDF.");
}

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return "";
  }
  return String(v);
}

async function parseXlsx(buf: Buffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await wb.xlsx.load(buf as any);
  const rows: string[][] = [];
  wb.eachSheet((ws) => {
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        vals[col - 1] = cellText(cell.value).trim();
      });
      rows.push(Array.from(vals, (v) => v ?? ""));
    });
  });
  return rows;
}

async function parseXls(buf: Buffer): Promise<string[][]> {
  // SheetJS (instalado desde la distribución oficial en la imagen Docker).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let XLSX: any;
  try {
    const modName = "xlsx";
    for (const base of [process.env.SHEETJS_DIR || "/opt/sheetjs", process.cwd()]) {
      try {
        XLSX = createRequire(path.join(base, "package.json"))(modName);
        break;
      } catch {}
    }
    if (!XLSX) throw new Error("xlsx no disponible");
  } catch {
    throw new HttpError(400, "No se pudo leer el formato .xls antiguo en este servidor. Abrí el archivo y guardalo como .xlsx o CSV.");
  }
  const wb = XLSX.read(buf, { type: "buffer", cellDates: true, dense: true });
  const rows: string[][] = [];
  for (const name of wb.SheetNames) {
    const data: unknown[][] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "" });
    for (const r of data) rows.push(r.map((c) => String(c ?? "").trim()));
  }
  return rows;
}

function parseCsv(buf: Buffer): string[][] {
  let text = buf.toString("utf8");
  if (text.includes("\uFFFD")) text = buf.toString("latin1");
  text = text.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/).slice(0, 5).join("\n");
  const delim = [";", "\t", ",", "|"].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) row.push(cell.trim()), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      rows.push(row);
      (row = []), (cell = "");
    } else cell += ch;
  }
  if (cell || row.length) row.push(cell.trim()), rows.push(row);
  return rows.filter((r) => r.some(Boolean));
}

const decode = (s: string) =>
  s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

async function parseDocx(buf: Buffer): Promise<string[][]> {
  const { value: html } = await mammoth.convertToHtml({ buffer: buf });
  const rows: string[][] = [];
  // Recorre bloques en orden: tablas y párrafos
  const re = /<table[\s\S]*?<\/table>|<(p|h[1-6]|li)[^>]*>([\s\S]*?)<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<table")) {
      for (const tr of m[0].match(/<tr[\s\S]*?<\/tr>/g) || []) {
        const cells = (tr.match(/<t[dh][\s\S]*?<\/t[dh]>/g) || []).map(decode);
        if (cells.some(Boolean)) rows.push(cells);
      }
    } else {
      const text = decode(m[2]);
      if (text) rows.push(...textToRows(text));
    }
  }
  return rows;
}

/** Convierte líneas de texto en filas: separa columnas por tabulaciones o 2+ espacios. */
function textToRows(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\f/g, "").trimEnd())
    .filter((l) => l.trim())
    .map((l) => l.trim().split(/\t+| {2,}/).map((c) => c.trim()));
}

async function parsePdf(buf: Buffer): Promise<{ rows: string[][]; ocr: boolean }> {
  const dir = await mkdtemp(path.join(tmpdir(), "ms-imp-"));
  try {
    const file = path.join(dir, "in.pdf");
    await writeFile(file, buf);
    let text = "";
    try {
      const r = await run("pdftotext", ["-layout", "-enc", "UTF-8", "-l", "200", file, "-"], { maxBuffer: 20 * 1024 * 1024, timeout: 60_000 });
      text = r.stdout;
    } catch {
      text = "";
    }
    if (text.replace(/\s/g, "").length >= 20) return { rows: textToRows(text), ocr: false };
    // PDF escaneado → OCR local con Tesseract (no se envía a servicios externos)
    await run("pdftoppm", ["-r", "300", "-gray", "-png", "-l", String(MAX_OCR_PAGES), file, path.join(dir, "p")], { timeout: 180_000 });
    const pages = (await readdir(dir)).filter((f) => f.startsWith("p") && f.endsWith(".png")).sort();
    let ocrText = "";
    for (const p of pages) {
      const r = await run("tesseract", [path.join(dir, p), "-", "-l", "spa", "--psm", "6"], { maxBuffer: 10 * 1024 * 1024, timeout: 120_000 });
      ocrText += r.stdout + "\n";
    }
    return { rows: textToRows(ocrText), ocr: true };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error("Error al procesar PDF", e);
    throw new HttpError(400, "No se pudo leer el PDF. Verificá el archivo o cargá los invitados manualmente.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function parseImportFile(name: string, buf: Buffer) {
  if (buf.length > MAX_IMPORT_BYTES) throw new HttpError(413, "El archivo supera el máximo de 10 MB.");
  const kind = detectKind(name, buf);
  let rows: string[][] = [];
  let ocr = false;
  try {
    if (kind === "xlsx") rows = await parseXlsx(buf);
    else if (kind === "xls") rows = await parseXls(buf);
    else if (kind === "csv") rows = parseCsv(buf);
    else if (kind === "docx") rows = await parseDocx(buf);
    else ({ rows, ocr } = await parsePdf(buf));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error("Error al importar", e);
    throw new HttpError(400, "No se pudo interpretar el archivo. Verificá que no esté dañado o protegido con contraseña.");
  }
  rows = rows.slice(0, 5000).map((r) => r.slice(0, 20).map((c) => String(c ?? "").slice(0, 200)));
  return { kind, rows, ocr };
}
