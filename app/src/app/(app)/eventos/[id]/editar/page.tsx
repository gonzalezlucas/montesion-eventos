import { notFound } from "next/navigation";
import { requirePageUser, MANAGERS } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmt } from "@/lib/tz";
import { EventForm, type EventFormValues } from "@/components/events/EventForm";

export const metadata = { title: "Editar evento" };

export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(MANAGERS);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const e = await prisma.event.findUnique({ where: { id }, include: { people: true, tables: { orderBy: { number: "asc" } } } });
  if (!e) notFound();
  const p = (r: string) => e.people.find((x) => x.role === r);
  const initial: EventFormValues = {
    type: e.type, date: fmt(e.startsAt, "yyyy-MM-dd"), startTime: fmt(e.startsAt, "HH:mm"), endTime: e.endsAt ? fmt(e.endsAt, "HH:mm") : "",
    contactName: e.contactName, contactPhone: e.contactPhone,
    extraContacts: (e.extraContacts as { name: string; phone: string }[] | null) ?? [], estimatedGuests: e.estimatedGuests?.toString() ?? "",
    internalNotes: e.internalNotes ?? "",
    p1First: p("PARTNER_1")?.firstName ?? "", p1Last: p("PARTNER_1")?.lastName ?? "",
    p2First: p("PARTNER_2")?.firstName ?? "", p2Last: p("PARTNER_2")?.lastName ?? "",
    hFirst: p("HONOREE")?.firstName ?? "", hLast: p("HONOREE")?.lastName ?? "",
    companyName: e.companyName ?? "", corporateName: e.corporateName ?? "",
    title: e.title, titleCustomized: e.titleCustomized, hasTables: e.hasTables,
    tableCount: e.tableCount?.toString() ?? "", tableCapacity: e.tableCapacity?.toString() ?? "",
    tableNames: e.tables.some((t) => t.name) ? e.tables.map((t) => t.name ?? "").join("\n").replace(/\n+$/, "") : "",
  };
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 text-4xl font-semibold">Editar evento</h1>
      <EventForm initial={initial} eventId={e.id} />
    </div>
  );
}
