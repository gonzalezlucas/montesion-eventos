import { prisma } from "@/lib/db";
import { route, ok } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";
import { getEventOr404 } from "@/lib/events";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requireApiUser(MANAGERS);
  const { id } = await params;
  await getEventOr404(id);
  const [audits, attendance] = await Promise.all([
    prisma.auditLog.findMany({ where: { eventId: id }, orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.attendanceLog.findMany({ where: { eventId: id }, orderBy: { createdAt: "desc" }, take: 500, include: { user: { select: { name: true } } } }),
  ]);
  const items = [
    ...audits.map((a) => ({ id: a.id, at: a.createdAt, actor: a.actor, action: a.action, kind: "audit" })),
    ...attendance.map((l) => ({
      id: l.id, at: l.createdAt, actor: l.user?.name ?? "—",
      action: l.action === "CHECK_IN" ? `Registró el ingreso de ${l.personName}` : `Revirtió el ingreso de ${l.personName}`,
      kind: "attendance",
    })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  return ok(items);
});
