"use client";

import { Credit } from "@/components/Credit";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Home, CalendarDays, PartyPopper, Wine, ClipboardCheck, Users, BarChart3, Settings, Bell, Menu, X, LogOut, KeyRound, ChevronsLeft, ChevronsRight,
} from "lucide-react";
import { api, fDateTime } from "@/lib/client";
import { cx, ToastProvider } from "./ui";
import { ThemeToggle } from "./ThemeToggle";
import { PendingCompletion, type PendingEvent } from "./PendingCompletion";

type U = { name: string; role: "ADMIN" | "ORGANIZER" | "RECEPTION" | "STOCK"; username: string };
const NAV = [
  { href: "/", label: "Inicio", icon: Home, roles: ["ADMIN", "ORGANIZER"] },
  { href: "/calendario", label: "Calendario", icon: CalendarDays, roles: ["ADMIN", "ORGANIZER"] },
  { href: "/eventos", label: "Eventos", icon: PartyPopper, roles: ["ADMIN", "ORGANIZER"] },
  { href: "/asistencia", label: "Asistencia / Cronograma", icon: ClipboardCheck, roles: ["ADMIN", "ORGANIZER", "RECEPTION"] },
  { href: "/bebidas", label: "Bebidas", icon: Wine, roles: ["STOCK"] },
  { href: "/stock", label: "Stock de bebidas", icon: Wine, roles: ["ADMIN", "ORGANIZER"] },
  { href: "/usuarios", label: "Usuarios", icon: Users, roles: ["ADMIN"] },
  { href: "/estadisticas", label: "Estadísticas", icon: BarChart3, roles: ["ADMIN", "ORGANIZER"] },
  { href: "/configuracion", label: "Configuración", icon: Settings, roles: ["ADMIN"] },
];
const ROLE_LABEL = { ADMIN: "Administrador", ORGANIZER: "Organizador", RECEPTION: "Recepción", STOCK: "Bebidas" };

type Notif = { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

export function AppShell({ user, pending, children }: { user: U; pending: PendingEvent[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem("ms-nav-collapsed") === "1"), []);
  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("ms-nav-collapsed", c ? "0" : "1");
      return !c;
    });
  };
  const items = NAV.filter((n) => n.roles.includes(user.role));
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const nav = (compact: boolean) => (
    <nav className="flex flex-1 flex-col gap-1 px-3">
      {items.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          title={compact ? label : undefined}
          className={cx(
            "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition",
            isActive(href) ? "bg-gold-soft font-medium text-ink" : "text-ink/70 hover:bg-sand hover:text-ink",
            compact && "justify-center px-0",
          )}
        >
          <Icon className={cx("size-[19px] shrink-0", isActive(href) ? "text-gold" : "")} strokeWidth={1.7} />
          {!compact && <span className="truncate">{label}</span>}
        </Link>
      ))}
    </nav>
  );

  return (
    <ToastProvider>
      <div className="flex min-h-dvh">
        {/* Barra lateral escritorio */}
        <aside className={cx("no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface transition-[width] lg:flex", collapsed ? "w-[76px]" : "w-64")}>
          <div className={cx("flex items-center px-5 pt-6 pb-5", collapsed && "justify-center px-2")}>
            {collapsed ? (
              <span className="font-serif text-2xl font-semibold text-gold">M</span>
            ) : (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/api/logo" alt="Montesion" className="logo-img h-12 w-auto" />
                <div className="mt-1 text-[11px] tracking-[0.25em] text-muted uppercase">Gestión de eventos</div>
              </div>
            )}
          </div>
          {nav(collapsed)}
          <div className="border-t border-line p-3">
            <button className={cx("btn-ghost btn-sm w-full text-muted", collapsed ? "justify-center" : "justify-start")} onClick={toggle} title={collapsed ? "Expandir menú" : "Contraer menú"}>
              {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Contraer menú</>}
            </button>
            {!collapsed && <Credit className="px-3 pt-2" />}
          </div>
        </aside>

        {/* Menú móvil */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setMobileOpen(false)}>
            <aside className="flex h-full w-72 flex-col bg-surface pb-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 pt-5 pb-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/api/logo" alt="Montesion" className="logo-img h-11 w-auto" />
                <button className="btn-ghost btn-sm" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú">
                  <X className="size-5" />
                </button>
              </div>
              {nav(false)}
              <Credit className="mt-auto px-5 pt-3" />
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-cream/90 px-3 backdrop-blur sm:px-6">
            <button className="btn-ghost btn-sm lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Abrir menú">
              <Menu className="size-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/api/logo" alt="Montesion" className="logo-img h-8 w-auto lg:hidden" />
            <div className="flex-1" />
            <ThemeToggle />
            {(user.role === "ADMIN" || user.role === "ORGANIZER") && <Bell_ />}
            <UserMenu user={user} />
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-7">{children}</main>
        </div>
      </div>
      {(user.role === "ADMIN" || user.role === "ORGANIZER") && <PendingCompletion events={pending} />}
    </ToastProvider>
  );
}

function Bell_() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ items: Notif[]; unread: number }>({ items: [], unread: 0 });
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const load = useCallback(() => api<{ items: Notif[]; unread: number }>("/api/notifications").then(setData).catch(() => {}), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const markRead = async (ids?: string[]) => {
    await api("/api/notifications", { body: ids ? { ids } : { all: true } }).catch(() => {});
    load();
  };
  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost btn-sm relative" onClick={() => setOpen((o) => !o)} aria-label="Notificaciones">
        <Bell className="size-5" strokeWidth={1.7} />
        {data.unread > 0 && (
          <span className="absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[11px] font-semibold text-white">
            {data.unread > 99 ? "99+" : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-serif text-lg font-semibold">Notificaciones</span>
            {data.unread > 0 && (
              <button className="text-sm text-gold hover:underline" onClick={() => markRead()}>
                Marcar todas como leídas
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-auto">
            {data.items.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">No hay notificaciones.</p>}
            {data.items.map((n) => (
              <button
                key={n.id}
                className={cx("block w-full border-b border-line/60 px-4 py-3 text-left hover:bg-cream", !n.readAt && "bg-gold-soft/40")}
                onClick={() => {
                  if (!n.readAt) markRead([n.id]);
                  setOpen(false);
                  if (n.link) router.push(n.link);
                }}
              >
                <div className="flex items-start gap-2">
                  {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold" />}
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium">{n.title}</div>
                    {n.body && <div className="text-sm text-muted">{n.body}</div>}
                    <div className="mt-0.5 text-xs text-muted/80">{fDateTime(n.createdAt)}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu({ user }: { user: U }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const logout = async () => {
    await api("/api/auth/logout", { body: {} }).catch(() => {});
    window.location.href = "/login";
  };
  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost btn-sm gap-2" onClick={() => setOpen((o) => !o)}>
        <span className="flex size-8 items-center justify-center rounded-full bg-ink text-sm font-medium text-cream">
          {user.name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-sm leading-tight font-medium">{user.name}</span>
          <span className="block text-xs leading-tight text-muted">{ROLE_LABEL[user.role]}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-surface py-1 shadow-xl">
          <Link href="/perfil" className="flex items-center gap-2 px-4 py-2.5 text-[15px] hover:bg-cream" onClick={() => setOpen(false)}>
            <KeyRound className="size-4 text-muted" /> Cambiar contraseña
          </Link>
          <button className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[15px] hover:bg-cream" onClick={logout}>
            <LogOut className="size-4 text-muted" /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}
