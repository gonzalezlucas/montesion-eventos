import Link from "next/link";
import { Users, CalendarClock, Wine } from "lucide-react";
import { cx } from "@/lib/cx";

/** Selector Invitados / Cronograma / Bebidas de la pantalla de recepción. */
export function KioskSwitch({ eventId, active }: { eventId: string; active: "guests" | "schedule" | "stock" }) {
  const items = [
    ["guests", "Invitados", Users, `/asistencia/${eventId}`],
    ["schedule", "Cronograma", CalendarClock, `/asistencia/${eventId}/cronograma`],
    ["stock", "Bebidas", Wine, `/asistencia/${eventId}/bebidas`],
  ] as const;
  return (
    <nav className="flex rounded-xl bg-cream p-1 ring-1 ring-line" aria-label="Sección">
      {items.map(([k, l, Icon, href]) => (
        <Link key={k} href={href} replace aria-current={active === k ? "page" : undefined}
          className={cx("flex min-h-11 items-center gap-2 rounded-lg px-3 text-[15px] sm:px-4", active === k ? "bg-gold text-white shadow-sm" : "text-ink/70")}>
          <Icon className="size-4" /><span className="hidden sm:inline">{l}</span>
        </Link>
      ))}
    </nav>
  );
}
