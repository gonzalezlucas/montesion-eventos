import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser, ALL_ROLES } from "@/lib/auth";
import { ScheduleKiosk } from "@/components/schedule/ScheduleKiosk";

export const metadata = { title: "Cronograma" };

export default async function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePageUser(ALL_ROLES);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const e = await prisma.event.findUnique({ where: { id }, select: { id: true, title: true, status: true } });
  if (!e) notFound();
  return <ScheduleKiosk event={e} user={{ isManager: me.role !== "RECEPTION" }} />;
}
