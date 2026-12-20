import { prisma } from "@/lib/db";
import { route, ok, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { readInvoiceText, MAX_INVOICE_BYTES } from "@/lib/invoiceServer";
import { matchProduct, parseInvoiceText } from "@/lib/invoice";

export const maxDuration = 300;

/** Lee una factura de compra (foto o PDF) y propone los renglones del ingreso. No guarda nada. */
export const POST = route(async (req) => {
  await requireApiUser(MANAGERS);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_INVOICE_BYTES + 100_000) return fail(413, "El archivo supera el máximo de 10 MB.");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "Elegí la foto o el PDF de la factura.");
  const { text, ocr } = await readInvoiceText(Buffer.from(await file.arrayBuffer()));
  const [products, aliases] = await Promise.all([
    prisma.product.findMany({ where: { active: true }, select: { id: true, name: true } }),
    prisma.productAlias.findMany(),
  ]);
  const amap = new Map(aliases.map((a) => [a.text, { productId: a.productId, factor: Number(a.factor) }]));
  const lines = parseInvoiceText(text).map((l) => ({ ...l, match: matchProduct(l.description, products, amap) }));
  return ok({ ocr, lines, text: text.slice(0, 20000) });
});
