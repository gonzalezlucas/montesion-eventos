import { route } from "@/lib/api";
import { requireApiUser, ALL_ROLES } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { schedulePdf } from "@/lib/scheduleServer";
import { audit } from "@/lib/audit";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(ALL_ROLES);
  const { id } = await params;
  const e = await getEventOr404(id);
  const withNotes = new URL(req.url).searchParams.get("notes") === "1";
  const buf = await schedulePdf(id, withNotes);
  const base = `Cronograma - ${e.title}`.replace(/[^\p{L}\p{N} .\-]/gu, "").slice(0, 120);
  await audit({ user: me, eventId: id, entity: "export", action: `Descargó el cronograma en PDF${withNotes ? " (con anotaciones)" : ""}` });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="cronograma.pdf"; filename*=UTF-8''${encodeURIComponent(base)}.pdf`,
      "Cache-Control": "no-store",
    },
  });
});
