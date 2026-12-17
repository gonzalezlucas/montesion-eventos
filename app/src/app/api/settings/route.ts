import { z } from "zod";
import { route, ok, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";

export const GET = route(async () => {
  await requireApiUser(["ADMIN"]);
  return ok(await getSettings());
});

const schema = z.object({
  venueName: z.string().trim().min(2).max(80).optional(),
  linkExpiryDays: z.coerce.number().int().min(1).max(365).optional(),
  upcomingDays: z.coerce.number().int().min(1).max(60).optional(),
  whatsappTemplate: z
    .string()
    .max(3000)
    .refine((s) => s.includes("{enlace}"), "El mensaje debe incluir {enlace}.")
    .optional(),
});

export const PUT = route(async (req) => {
  const me = await requireApiUser(["ADMIN"]);
  const body = schema.parse(await readJson(req));
  await saveSettings(body);
  await audit({ user: me, action: "Modificó la configuración general", entity: "settings", details: { campos: Object.keys(body) } });
  return ok(await getSettings());
});
