import { prisma } from "@/lib/db";
import { route, ok, fail } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const POST = route<{ id: string; batchId: string }>(async (_req, { params }) => {
  const me = await requireApiUser(MANAGERS);
  const { id, batchId } = await params;
  const batch = await prisma.importBatch.findFirst({ where: { id: batchId, eventId: id } });
  if (!batch) return fail(404, "Importación no encontrada.");
  if (batch.undoneAt) return fail(400, "Esta importación ya fue deshecha.");
  const checked = await prisma.guest.count({ where: { importBatchId: batchId, checkedInAt: { not: null } } });
  if (checked > 0) return fail(400, `No se puede deshacer: ${checked} invitado(s) de esta importación ya registraron su ingreso.`);
  const r = await prisma.guest.deleteMany({ where: { importBatchId: batchId, checkedInAt: null } });
  await prisma.importBatch.update({ where: { id: batchId }, data: { undoneAt: new Date() } });
  await audit({ user: me, eventId: id, entity: "import", entityId: batchId, action: `Deshizo la importación «${batch.fileName}» (${r.count} invitados eliminados)` });
  return ok({ removed: r.count });
});
