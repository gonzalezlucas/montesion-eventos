"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { X, CheckCircle2, AlertCircle, Info, Loader2 } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("animate-spin", className || "size-5")} aria-hidden />;
}

export function Modal({
  open, onClose, title, children, wide, footer,
}: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; wide?: boolean; footer?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={cx("max-h-[92dvh] w-full overflow-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-4">
          <h2 className="text-2xl font-semibold">{title}</h2>
          <button className="btn-ghost btn-sm -mr-2" onClick={onClose} aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-line bg-white px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

type Toast = { id: number; kind: "ok" | "error" | "info"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, kind, text }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === "error" ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={cx(
              "pointer-events-auto flex max-w-md items-start gap-2 rounded-xl px-4 py-3 text-[15px] shadow-lg",
              t.kind === "ok" && "bg-ink text-white",
              t.kind === "error" && "bg-bad text-white",
              t.kind === "info" && "bg-white text-ink ring-1 ring-line",
            )}
          >
            {t.kind === "ok" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : t.kind === "error" ? <AlertCircle className="mt-0.5 size-4 shrink-0" /> : <Info className="mt-0.5 size-4 shrink-0" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Stat({ label, value, icon, tone }: { label: string; value: React.ReactNode; icon?: React.ReactNode; tone?: "gold" | "ok" | "warn" }) {
  return (
    <div className="card flex items-center gap-4 p-4 sm:p-5">
      {icon && (
        <div className={cx("flex size-11 shrink-0 items-center justify-center rounded-xl", tone === "ok" ? "bg-ok-soft text-ok" : tone === "warn" ? "bg-warn-soft text-warn" : "bg-gold-soft text-gold")}>
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="font-serif text-3xl leading-none font-semibold">{value}</div>
        <div className="mt-1 truncate text-sm text-muted">{label}</div>
      </div>
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon?: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-gold-light">{icon}</div>}
      <div className="font-serif text-xl font-semibold">{title}</div>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const STATUS_TONES: Record<string, string> = {
  SCHEDULED: "bg-gold-soft text-gold",
  DONE: "bg-ok-soft text-ok",
  CANCELLED: "bg-bad-soft text-bad",
  PENDING: "bg-warn-soft text-warn",
  IN_PROGRESS: "bg-sand text-ink/80",
  RECEIVED: "bg-ok-soft text-ok",
  CLOSED: "bg-ink/90 text-white",
};
export function StatusBadge({ value, label }: { value: string; label: string }) {
  return <span className={cx("badge", STATUS_TONES[value] || "bg-sand text-ink")}>{label}</span>;
}

export function confirmDialog(text: string) {
  return typeof window !== "undefined" ? window.confirm(text) : false;
}
