import { route, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { EXPORT_KINDS, toPdf, toXlsx, type ExportKind } from "@/lib/exports";
import { audit } from "@/lib/audit";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  const e = await getEventOr404(id);
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") as ExportKind;
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "xlsx";
  if (!(kind in EXPORT_KINDS)) return fail(400, "Tipo de informe inválido.");
  const buf = format === "pdf" ? await toPdf(id, kind) : await toXlsx(id, kind);
  const base = `${EXPORT_KINDS[kind]} - ${e.title}`.replace(/[^\p{L}\p{N} .\-]/gu, "").slice(0, 120);
  await audit({ user: me, eventId: id, entity: "export", action: `Descargó «${EXPORT_KINDS[kind]}» (${format.toUpperCase()})` });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="export.${format}"; filename*=UTF-8''${encodeURIComponent(base)}.${format}`,
      "Cache-Control": "no-store",
    },
  });
});
