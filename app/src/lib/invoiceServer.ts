import "server-only";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { HttpError } from "./auth";

const run = promisify(execFile);
export const MAX_INVOICE_BYTES = 10 * 1024 * 1024;

function kindOf(buf: Buffer): "pdf" | "jpg" | "png" | "webp" {
  if (buf.subarray(0, 5).toString() === "%PDF-") return "pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "jpg";
  if (buf.subarray(1, 4).toString() === "PNG") return "png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "webp";
  throw new HttpError(400, "Formato no admitido. Subí una foto (JPG o PNG) o el PDF de la factura.");
}

const ocr = async (file: string) =>
  (await run("tesseract", [file, "-", "-l", "spa", "--psm", "6"], { maxBuffer: 10 * 1024 * 1024, timeout: 120_000 })).stdout;

/** Texto de la factura: del PDF si lo trae, si no OCR local con Tesseract. Nada sale del servidor. */
export async function readInvoiceText(buf: Buffer): Promise<{ text: string; ocr: boolean }> {
  if (buf.length > MAX_INVOICE_BYTES) throw new HttpError(413, "El archivo supera el máximo de 10 MB.");
  const kind = kindOf(buf);
  const dir = await mkdtemp(path.join(tmpdir(), "ms-fac-"));
  try {
    const file = path.join(dir, `in.${kind}`);
    await writeFile(file, buf);
    if (kind !== "pdf") return { text: await ocr(file), ocr: true };
    const r = await run("pdftotext", ["-layout", "-enc", "UTF-8", "-l", "5", file, "-"], { maxBuffer: 10 * 1024 * 1024, timeout: 60_000 }).catch(() => ({ stdout: "" }));
    if (r.stdout.replace(/\s/g, "").length >= 30) return { text: r.stdout, ocr: false };
    await run("pdftoppm", ["-r", "300", "-gray", "-png", "-l", "5", file, path.join(dir, "p")], { timeout: 120_000 });
    const pages = (await readdir(dir)).filter((f) => f.startsWith("p") && f.endsWith(".png")).sort();
    let text = "";
    for (const p of pages) text += (await ocr(path.join(dir, p))) + "\n";
    return { text, ocr: true };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error("Error al leer la factura", e);
    throw new HttpError(400, "No se pudo leer la factura. Probá con otra foto, más derecha y con buena luz.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
