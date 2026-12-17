import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, fail, readJson } from "@/lib/api";
import { clientInfo, createSession, isLoginBlocked, verifyPassword, hashPassword } from "@/lib/auth";
import { audit } from "@/lib/audit";

const schema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Ingresá tu usuario.").max(60),
  password: z.string().min(1, "Ingresá tu contraseña.").max(200),
});

// Hash ficticio para igualar tiempos cuando el usuario no existe.
let dummyHash: string | null = null;

export const POST = route(async (req) => {
  const { username, password } = schema.parse(await readJson(req));
  const { ip } = await clientInfo();
  if (await isLoginBlocked(username, ip)) {
    return fail(429, "Demasiados intentos fallidos. Esperá 15 minutos e intentá nuevamente.");
  }
  const user = await prisma.user.findUnique({ where: { username } });
  dummyHash ??= await hashPassword("montesion-dummy-password-1");
  const valid = await verifyPassword(user?.passwordHash ?? dummyHash, password);
  const success = Boolean(user && user.active && valid);
  await prisma.loginAttempt.create({ data: { username, ip, success } });
  if (!success || !user) {
    if (user && valid && !user.active) return fail(403, "Tu cuenta está desactivada. Consultá con un administrador.");
    return fail(401, "Usuario o contraseña incorrectos.");
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  await audit({ user: { ...user }, action: "Inicio de sesión", entity: "user", entityId: user.id, details: { ip } });
  return ok({ ok: true, role: user.role, mustChangePassword: user.mustChangePassword });
});
