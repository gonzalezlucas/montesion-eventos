import { fromZonedTime, toZonedTime, formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";

export const TZ = "America/Argentina/Buenos_Aires";

/** Convierte fecha (YYYY-MM-DD) + hora (HH:mm) de Buenos Aires a Date UTC. */
export function zonedToUtc(date: string, time: string): Date {
  return fromZonedTime(`${date}T${time || "00:00"}:00`, TZ);
}

export function fmt(d: Date | string | null | undefined, pattern: string): string {
  if (!d) return "";
  return formatInTimeZone(new Date(d), TZ, pattern, { locale: es });
}

/** DD/MM/AAAA */
export const fmtDate = (d: Date | string | null | undefined) => fmt(d, "dd/MM/yyyy");
/** DD/MM/AAAA HH:mm */
export const fmtDateTime = (d: Date | string | null | undefined) => fmt(d, "dd/MM/yyyy HH:mm");
export const fmtTime = (d: Date | string | null | undefined) => fmt(d, "HH:mm");
/** 19 de diciembre de 2026 */
export const fmtLong = (d: Date | string | null | undefined) => fmt(d, "d 'de' MMMM 'de' yyyy");
export const isoDate = (d: Date | string) => fmt(d, "yyyy-MM-dd");

export function zonedNow() {
  return toZonedTime(new Date(), TZ);
}

/** Inicio del día de hoy (Buenos Aires) expresado en UTC. */
export function startOfTodayUtc(): Date {
  return zonedToUtc(fmt(new Date(), "yyyy-MM-dd"), "00:00");
}
