import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { prisma } from "./db";
import type { Role, User } from "@/generated/prisma/client";

export const SESSION_COOKIE = "ms_session";
const SESSION_DAYS = 7;

export type SessionUser = Pick<
  User,
  "id" | "username" | "name" | "role" | "canAddLateGuests" | "mustChangePassword"
>;

export const hashPassword = (pw: string) => hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (h: string, pw: string) => verify(h, pw).catch(() => false);

export function sha256(s: string) {
  return createHash("sha256").update(s).digest("hex");
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export async function clientInfo() {
  const h = await headers();
  const ip =
    h.get("cf-connecting-ip") ||
    h.get("x-real-ip") ||
    (h.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "desconocida";
  return { ip, userAgent: (h.get("user-agent") || "").slice(0, 300) };
}

export async function createSession(userId: string) {
  const token = randomToken();
  const { ip, userAgent } = await clientInfo();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await prisma.session.create({ data: { tokenHash: sha256(token), userId, expiresAt, ip, userAgent } });
  const c = await cookies();
  c.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE !== "false" && process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  c.delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date() || !session.user.active) return null;
  // Renovación deslizante (como máximo una vez por hora)
  if (Date.now() - session.lastSeenAt.getTime() > 36e5) {
    await prisma.session.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) },
    });
  }
  const u = session.user;
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    canAddLateGuests: u.canAddLateGuests,
    mustChangePassword: u.mustChangePassword,
  };
}

/** Para páginas: redirige al login si no hay sesión o si el rol no alcanza. */
export async function requirePageUser(roles?: Role[]): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role)) redirect(homePath(u.role));
  return u;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Para APIs: lanza HttpError 401/403. */
export async function requireApiUser(roles?: Role[]): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) throw new HttpError(401, "Sesión vencida. Volvé a iniciar sesión.");
  if (roles && !roles.includes(u.role)) throw new HttpError(403, "No tenés permisos para esta acción.");
  return u;
}

export const MANAGERS: Role[] = ["ADMIN", "ORGANIZER"];
/** Todos menos el empleado de bebidas, que sólo entra a la parte de bebidas. */
export const ALL_ROLES: Role[] = ["ADMIN", "ORGANIZER", "RECEPTION"];
/** Quienes pueden completar el salón y cargar conteos de un evento. */
export const STOCK_STAFF: Role[] = ["ADMIN", "ORGANIZER", "RECEPTION", "STOCK"];

export const isManager = (u: Pick<SessionUser, "role">) => u.role === "ADMIN" || u.role === "ORGANIZER";

/** Pantalla de inicio de cada perfil. */
export function homePath(role: Role) {
  return role === "RECEPTION" ? "/asistencia" : role === "STOCK" ? "/bebidas" : "/";
}

export function canAddLate(u: SessionUser) {
  return u.role !== "RECEPTION" || u.canAddLateGuests;
}

// --- Protección contra intentos reiterados ---
const WINDOW_MS = 15 * 60 * 1000;
export async function isLoginBlocked(username: string, ip: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  const [byUser, byIp] = await Promise.all([
    prisma.loginAttempt.count({ where: { username, success: false, createdAt: { gte: since } } }),
    prisma.loginAttempt.count({ where: { ip, success: false, createdAt: { gte: since } } }),
  ]);
  return byUser >= 5 || byIp >= 20;
}

export function validatePassword(pw: string): string | null {
  if (typeof pw !== "string" || pw.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (pw.length > 200) return "La contraseña es demasiado larga.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "La contraseña debe incluir letras y números.";
  return null;
}
