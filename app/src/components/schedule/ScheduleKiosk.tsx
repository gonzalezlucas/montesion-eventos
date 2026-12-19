"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Maximize, Minimize } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useToast } from "@/components/ui";
import { ScheduleBoard } from "./ScheduleBoard";
import { KioskSwitch } from "./KioskSwitch";

export function ScheduleKiosk({ event, user }: { event: { id: string; title: string; status: string }; user: { isManager: boolean } }) {
  const [full, setFull] = useState(false);
  const toast = useToast();
  useEffect(() => {
    const h = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  // Mantener la pantalla encendida mientras se usa
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => toast("info", "Este dispositivo no permite pantalla completa desde el navegador. Agregá la app a la pantalla de inicio."));
  };
  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 px-3 py-3 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3">
          <Link href={user.isManager ? `/eventos/${event.id}?tab=cronograma` : "/asistencia"} className="btn-ghost btn-sm" aria-label="Volver"><ArrowLeft className="size-5" /></Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/api/logo" alt="Montesion" className="logo-img hidden h-10 w-auto md:block" />
          <div className="min-w-0 flex-1 md:border-l md:border-line md:pl-4">
            <div className="text-xs tracking-[0.25em] text-gold uppercase">Cronograma</div>
            <div className="truncate font-serif text-xl font-semibold sm:text-2xl">{event.title}</div>
          </div>
          <KioskSwitch eventId={event.id} active="schedule" />
          <ThemeToggle className="btn-outline btn-sm" />
          <button className="btn-outline btn-sm" onClick={toggleFull} aria-label="Pantalla completa">{full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}</button>
        </div>
      </header>
      <main className="w-full flex-1 px-3 py-5 sm:px-6">
        <ScheduleBoard eventId={event.id} mode="kiosk" disabled={event.status === "CANCELLED"} />
      </main>
    </div>
  );
}
