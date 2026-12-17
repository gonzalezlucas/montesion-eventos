import { mkdir, writeFile, rm } from "node:fs/promises";
import { route, ok, fail } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { CUSTOM_LOGO, DATA_DIR } from "@/lib/logo";
import { audit } from "@/lib/audit";

export const POST = route(async (req) => {
  const me = await requireApiUser(["ADMIN"]);
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "Seleccioná una imagen PNG.");
  if (file.size > 2 * 1024 * 1024) return fail(413, "La imagen supera los 2 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return fail(400, "El logo debe ser una imagen PNG (idealmente con fondo transparente).");
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(CUSTOM_LOGO, buf);
  await audit({ user: me, action: "Actualizó el logo", entity: "settings" });
  return ok();
});

export const DELETE = route(async () => {
  const me = await requireApiUser(["ADMIN"]);
  await rm(CUSTOM_LOGO, { force: true });
  await audit({ user: me, action: "Restauró el logo original", entity: "settings" });
  return ok();
});
