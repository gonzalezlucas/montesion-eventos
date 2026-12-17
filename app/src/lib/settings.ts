import "server-only";
import { prisma } from "./db";

export type Settings = {
  venueName: string;
  linkExpiryDays: number;
  upcomingDays: number;
  whatsappTemplate: string;
};

export const DEFAULT_TEMPLATE = `*Montesion Eventos*

¡Hola! ¿Cómo estás?

Desde Montesion Eventos te solicitamos completar el listado de invitados y proveedores externos correspondientes a tu próximo evento: *{evento}* ({fecha}).

Podés cargar los datos ingresando en el siguiente enlace:

{enlace}

Recordá verificar los nombres, apellidos y las mesas asignadas antes de finalizar.

¡Muchas gracias!

Montesion Eventos`;

export const DEFAULT_SETTINGS: Settings = {
  venueName: "Montesion Eventos",
  linkExpiryDays: 60,
  upcomingDays: 7,
  whatsappTemplate: DEFAULT_TEMPLATE,
};

export async function getSettings(): Promise<Settings> {
  const rows = await prisma.setting.findMany();
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return s as Settings;
}

export async function saveSettings(partial: Partial<Settings>) {
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined) continue;
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
}

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
