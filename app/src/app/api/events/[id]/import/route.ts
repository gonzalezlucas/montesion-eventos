import { prisma } from "@/lib/db";
import { route, ok, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";
import { parseImportFile, MAX_IMPORT_BYTES } from "@/lib/importer";
import { detectMapping } from "@/lib/interpret";

export const maxDuration = 300;

/** Analiza un archivo y devuelve la tabla cruda + el mapeo detectado. No guarda nada. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  await requireApiUser(MANAGERS);
  const { id } = await params;
  await getEventOr404(id);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_IMPORT_BYTES + 100_000) return fail(413, "El archivo supera el máximo de 10 MB.");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "Seleccioná un archivo.");
  const buf = Buffer.from(await file.arrayBuffer());
  const { kind, rows, ocr } = await parseImportFile(file.name, buf);
  const existing = await prisma.guest.findMany({ where: { eventId: id }, select: { searchKey: true } });
  return ok({
    fileName: file.name.slice(0, 200),
    kind,
    ocr,
    rows,
    mapping: detectMapping(rows),
    existingKeys: existing.map((g) => g.searchKey),
  });
});

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(MANAGERS);
  const { id } = await params;
  const batches = await prisma.importBatch.findMany({
    where: { eventId: id },
    orderBy: { createdAt: "desc" },
    include: { createdBy: { select: { name: true } }, _count: { select: { guests: true } } },
  });
  const withCheck = await Promise.all(
    batches.map(async (b) => ({
      ...b,
      checkedIn: await prisma.guest.count({ where: { importBatchId: b.id, checkedInAt: { not: null } } }),
    })),
  );
  return ok(withCheck);
});
