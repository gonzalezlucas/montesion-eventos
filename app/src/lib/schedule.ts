// Utilidades del cronograma que se usan tanto en el servidor como en el navegador.

export type ScheduleItemVM = {
  id: string;
  time: string; // "HH:mm"
  title: string;
  notes: string | null;
  done: boolean;
  doneAt: string | null;
  updatedBy: string | null;
  updatedAt: string;
};

/** Minutos que se permiten antes de la hora de inicio sin que el momento pase "al día siguiente". */
const BEFORE_START = 180;

export const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/**
 * Posición del momento dentro de la noche: las horas posteriores a la medianoche
 * (01:00, 02:30…) van después de las de la noche anterior (20:00, 23:15…).
 */
export function nightOrder(time: string, startTime: string) {
  return (toMinutes(time) - toMinutes(startTime) + 1440 + BEFORE_START) % 1440;
}

export function sortSchedule<T extends { time: string }>(items: T[], startTime: string): T[] {
  return [...items].sort((a, b) => nightOrder(a.time, startTime) - nightOrder(b.time, startTime));
}

/** Fecha y hora real del momento, a partir del inicio del evento. */
export function itemDate(time: string, startsAt: Date | string, startTime: string) {
  const offset = nightOrder(time, startTime) - BEFORE_START;
  return new Date(new Date(startsAt).getTime() + offset * 60000);
}

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Lee un cronograma escrito a mano, por ejemplo:
 *   20:00hs………Llegada de Invitados
 *   01:45hs… …   Torta / Palabras /Brindis
 * Las líneas sin hora se ignoran (títulos, fecha, etc.).
 */
export function parseScheduleText(text: string): { time: string; title: string }[] {
  const out: { time: string; title: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^\s*(\d{1,2})\s*[:.h]\s*(\d{2})\s*(?:hs?\.?|horas?)?\s*[.…·\-–—_:|\s]*(.*)$/i);
    if (!m) continue;
    const h = Number(m[1]), min = Number(m[2]);
    if (h > 23 || min > 59) continue;
    const title = m[3].replace(/^[.…·\-–—_:|\s]+/, "").replace(/\s+/g, " ").trim();
    if (!title) continue;
    out.push({ time: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, title: title.slice(0, 120) });
  }
  return out;
}

/** Texto para compartir por WhatsApp (con formato de negritas de WhatsApp). */
export function scheduleWhatsAppText(opts: { title: string; dateLabel: string; venue?: string; items: { time: string; title: string }[] }) {
  const lines = [
    `*CRONOGRAMA · ${opts.dateLabel.toUpperCase()}*`,
    `*${opts.title.toUpperCase()}*`,
    "",
    ...opts.items.map((i) => `${i.time} hs ··· ${i.title}`),
    "",
    opts.venue || "Montesion Eventos",
  ];
  return lines.join("\n");
}

/** Sugerencias rápidas para cargar actividades sin tipear. */
export const SCHEDULE_SUGGESTIONS = [
  "Llegada de invitados",
  "Entrada de la novia",
  "Entrada de la quinceañera",
  "Ceremonia",
  "Fotos en el parque",
  "Recepción / Bandejeo",
  "Pasan al salón principal",
  "Entrada en calor",
  "Tanda de baile",
  "Plato principal",
  "Vals",
  "Torta / Palabras / Brindis",
  "Mesa dulce",
  "Cotillón",
  "Fin de fiesta (comida)",
  "Cierre de barra de alcohol",
  "Final de fiesta",
];
