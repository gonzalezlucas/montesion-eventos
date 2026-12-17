import { requirePageUser, MANAGERS } from "@/lib/auth";
import { EventForm, emptyEvent } from "@/components/events/EventForm";

export const metadata = { title: "Nuevo evento" };

export default async function NewEvent({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  await requirePageUser(MANAGERS);
  const { fecha } = await searchParams;
  const date = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : "";
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 text-4xl font-semibold">Nuevo evento</h1>
      <EventForm initial={{ ...emptyEvent, date }} />
    </div>
  );
}
