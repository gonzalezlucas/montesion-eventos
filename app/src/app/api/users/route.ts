import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, fail, readJson } from "@/lib/api";
import { requireApiUser, hashPassword, validatePassword } from "@/lib/auth";
import { audit } from "@/lib/audit";

const publicFields = {
  id: true, username: true, name: true, email: true, role: true, canAddLateGuests: true,
  active: true, lastLoginAt: true, createdAt: true, mustChangePassword: true,
} as const;

export const GET = route(async () => {
  await requireApiUser(["ADMIN"]);
  const users = await prisma.user.findMany({ select: publicFields, orderBy: { name: "asc" } });
  return ok(users);
});

const createSchema = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, "El usuario debe tener entre 3 y 40 caracteres (letras, números, punto, guion)."),
  name: z.string().trim().min(2, "Ingresá el nombre.").max(80),
  email: z.string().trim().email("Email inválido.").max(120).optional().or(z.literal("")),
  role: z.enum(["ADMIN", "ORGANIZER", "RECEPTION", "STOCK"]),
  canAddLateGuests: z.boolean().optional(),
  password: z.string(),
});

export const POST = route(async (req) => {
  const me = await requireApiUser(["ADMIN"]);
  const data = createSchema.parse(await readJson(req));
  const err = validatePassword(data.password);
  if (err) return fail(400, err);
  if (await prisma.user.findUnique({ where: { username: data.username } })) return fail(409, "Ese nombre de usuario ya existe.");
  const user = await prisma.user.create({
    data: {
      username: data.username,
      name: data.name,
      email: data.email || null,
      role: data.role,
      canAddLateGuests: data.role === "RECEPTION" ? Boolean(data.canAddLateGuests) : data.role !== "STOCK",
      passwordHash: await hashPassword(data.password),
      mustChangePassword: false,
    },
    select: publicFields,
  });
  await audit({ user: me, action: `Creó el usuario ${user.username}`, entity: "user", entityId: user.id, details: { role: user.role } });
  return ok(user);
});
