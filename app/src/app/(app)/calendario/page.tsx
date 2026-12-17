import { requirePageUser, MANAGERS } from "@/lib/auth";
import { CalendarView } from "@/components/CalendarView";

export const metadata = { title: "Calendario" };

export default async function CalendarPage() {
  await requirePageUser(MANAGERS);
  return <CalendarView />;
}
