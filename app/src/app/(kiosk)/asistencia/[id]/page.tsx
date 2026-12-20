import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser, ALL_ROLES, canAddLate } from "@/lib/auth";
import { fmtDate } from "@/lib/tz";
import { AttendanceScreen } from "@/components/attendance/AttendanceScreen";

export const metadata = { title: "Control de asistencia" };

export default async function AttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePageUser(ALL_ROLES);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const e = await prisma.event.findUnique({ where: { id } });
  if (!e) notFound();
  return (
    <AttendanceScreen
      event={{ id: e.id, title: e.title, date: fmtDate(e.startsAt), hasTables: e.hasTables, status: e.status }}
      user={{ name: me.name, canAddLate: canAddLate(me), isManager: me.role !== "RECEPTION" }}
    />
  );
}
