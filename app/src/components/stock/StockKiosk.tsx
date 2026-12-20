"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { KioskSwitch } from "@/components/schedule/KioskSwitch";
import { EventStockBoard } from "./EventStockBoard";

export function StockKiosk({ event, user }: { event: { id: string; title: string }; user: { isManager: boolean; stockOnly?: boolean } }) {
  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 px-3 py-3 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3">
          <Link href={user.isManager ? `/eventos/${event.id}?tab=bebidas` : user.stockOnly ? "/bebidas" : "/asistencia"} className="btn-ghost btn-sm" aria-label="Volver"><ArrowLeft className="size-5" /></Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/api/logo" alt="Montesion" className="logo-img hidden h-10 w-auto md:block" />
          <div className="min-w-0 flex-1 md:border-l md:border-line md:pl-4">
            <div className="text-xs tracking-[0.25em] text-gold uppercase">Bebidas</div>
            <div className="truncate font-serif text-xl font-semibold sm:text-2xl">{event.title}</div>
          </div>
          {!user.stockOnly && <KioskSwitch eventId={event.id} active="stock" />}
          <ThemeToggle className="btn-outline btn-sm" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-5 sm:px-6">
        <EventStockBoard eventId={event.id} mode="kiosk" />
      </main>
    </div>
  );
}
