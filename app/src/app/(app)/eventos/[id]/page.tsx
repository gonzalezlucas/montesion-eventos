import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageUser, MANAGERS } from "@/lib/auth";
import { eventCounts } from "@/lib/events";
import { fmtLong, fmt } from "@/lib/tz";
import { EventView } from "@/components/events/EventView";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Evento" };
  const e = await prisma.event.findUnique({ where: { id }, select: { title: true } });
  return { title: e?.title ?? "Evento" };
}

export default async function EventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requirePageUser(MANAGERS);
  const { id } = await params;
  const { tab } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const e = await prisma.event.findUnique({ where: { id }, include: { people: true, createdBy: { select: { name: true } } } });
  if (!e) notFound();
  const counts = await eventCounts(id);
  return (
    <EventView
      tab={tab || "info"}
      counts={counts}
      event={{
        id: e.id, type: e.type, title: e.title, status: e.status, listStatus: e.listStatus, hasSpecialDiets: e.hasSpecialDiets,
        dateLong: fmtLong(e.startsAt), startTime: fmt(e.startsAt, "HH:mm"), endTime: e.endsAt ? fmt(e.endsAt, "HH:mm") : null,
        contactName: e.contactName, contactPhone: e.contactPhone,
        extraContacts: (e.extraContacts as { name: string; phone: string }[] | null) ?? [], estimatedGuests: e.estimatedGuests,
        internalNotes: e.internalNotes, companyName: e.companyName, corporateName: e.corporateName,
        hasTables: e.hasTables, tableCount: e.tableCount, tableCapacity: e.tableCapacity,
        people: e.people.map((p) => ({ role: p.role, firstName: p.firstName, lastName: p.lastName })),
        createdBy: e.createdBy?.name ?? null, createdAt: e.createdAt.toISOString(), completedAt: e.completedAt?.toISOString() ?? null,
        isPast: (e.endsAt ?? e.startsAt) < new Date(),
      }}
    />
  );
}
