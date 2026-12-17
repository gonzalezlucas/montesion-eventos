import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404, ensureTable, assertTablesExist } from "@/lib/events";
import { audit } from "@/lib/audit";
import { cleanName, searchKey, titleCase } from "@/lib/text";

const schema = z.object({
  fileName: z.string().max(200),
  fileType: z.string().max(10),
  detectedCount: z.number().int().min(0).max(100000),
  rows: z
    .array(
      z.object({
        firstName: z.string().max(80),
        lastName: z.string().max(80),
        tableNumber: z.number().int().min(1).max(999).nullable().optional(),
      }),
    )
    .min(1, "No hay invitados para importar.")
    .max(5000),
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id } = await params;
  const e = await getEventOr404(id);
  const body = schema.parse(await readJson(req));
  const rows = body.rows
    .map((r) => ({ firstName: titleCase(cleanName(r.firstName)), lastName: titleCase(cleanName(r.lastName)), tableNumber: r.tableNumber ?? null }))
    .filter((r) => r.firstName || r.lastName);

  const tableIds = new Map<number, string | null>();
  if (e.hasTables) {
    await assertTablesExist(id, rows.map((r) => r.tableNumber));
    for (const n of new Set(rows.map((r) => r.tableNumber).filter((n): n is number => n != null))) {
      tableIds.set(n, await ensureTable(id, n));
    }
  }
  const batch = await prisma.importBatch.create({
    data: {
      eventId: id, fileName: body.fileName, fileType: body.fileType, detectedCount: body.detectedCount,
      importedCount: rows.length, createdById: me.id,
    },
  });
  await prisma.guest.createMany({
    data: rows.map((r) => ({
      eventId: id,
      firstName: r.firstName || "-",
      lastName: r.lastName || "-",
      searchKey: searchKey(r.lastName, r.firstName),
      tableId: e.hasTables && r.tableNumber ? tableIds.get(r.tableNumber) ?? null : null,
      source: "IMPORT" as const,
      importBatchId: batch.id,
    })),
  });
  if (e.listStatus === "PENDING") await prisma.event.update({ where: { id }, data: { listStatus: "IN_PROGRESS" } });
  await audit({
    user: me, eventId: id, entity: "import", entityId: batch.id,
    action: `Importó ${rows.length} invitados desde «${body.fileName}»`,
  });
  return ok({ batchId: batch.id, imported: rows.length });
});
