"use client";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method || (opts.body || opts.form ? "POST" : "GET"),
      headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      cache: "no-store",
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "Sin conexión con el servidor. Verificá la conexión a internet.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/public") && !url.startsWith("/api/auth/login")) {
      window.location.href = "/login";
    }
    throw new ApiError(res.status, (data as { error?: string }).error || "Ocurrió un error. Intentá nuevamente.");
  }
  return data as T;
}

const TZ = "America/Argentina/Buenos_Aires";
export const fDate = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("es-AR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(d)) : "";
export const fTime = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(d)) : "";
export const fDateTime = (d: string | Date | null | undefined) => (d ? `${fDate(d)} ${fTime(d)}` : "");
export const fLong = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("es-AR", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }).format(new Date(d)) : "";
export const isoDateTz = (d: string | Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
export const timeTz = (d: string | Date) => fTime(d);

export function norm(s: string) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
