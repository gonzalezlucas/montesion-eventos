import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, fail, readJson } from "@/lib/api";
import { requireApiUser, verifyPassword, hashPassword, validatePassword, sha256, SESSION_COOKIE } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { cookies } from "next/headers";

const schema = z.object({ current: z.string().max(200), next: z.string().max(200) });

export const POST = route(async (req) => {
  const me = await requireApiUser();
  const { current, next } = schema.parse(await readJson(req));
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!(await verifyPassword(user.passwordHash, current))) return fail(400, "La contraseña actual no es correcta.");
  const err = validatePassword(next);
  if (err) return fail(400, err);
  await prisma.user.update({
    where: { id: me.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false },
  });
  // Cerrar las demás sesiones del usuario
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await prisma.session.deleteMany({ where: { userId: me.id, NOT: { tokenHash: sha256(token || "") } } });
  await audit({ user: me, action: "Cambio de contraseña personal", entity: "user", entityId: me.id });
  return ok();
});
