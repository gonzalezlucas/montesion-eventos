import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, ok, fail, readJson } from "@/lib/api";
import { requireApiUser, hashPassword, validatePassword } from "@/lib/auth";
import { audit } from "@/lib/audit";

const schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email("Email inválido.").max(120).optional().or(z.literal("")),
  role: z.enum(["ADMIN", "ORGANIZER", "RECEPTION", "STOCK"]).optional(),
  canAddLateGuests: z.boolean().optional(),
  active: z.boolean().optional(),
  resetPassword: z.string().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const me = await requireApiUser(["ADMIN"]);
  const { id } = await params;
  const body = schema.parse(await readJson(req));
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return fail(404, "Usuario no encontrado.");

  if (id === me.id && (body.active === false || (body.role && body.role !== "ADMIN"))) {
    return fail(400, "No podés desactivar tu propia cuenta ni quitarte el rol de administrador.");
  }
  if (target.role === "ADMIN" && (body.active === false || (body.role && body.role !== "ADMIN"))) {
    const admins = await prisma.user.count({ where: { role: "ADMIN", active: true } });
    if (admins <= 1) return fail(400, "Debe quedar al menos un administrador activo.");
  }

  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.email !== undefined) data.email = body.email || null;
  if (body.role !== undefined) data.role = body.role;
  if (body.canAddLateGuests !== undefined) data.canAddLateGuests = body.canAddLateGuests;
  if (body.active !== undefined) data.active = body.active;
  if (body.resetPassword) {
    const err = validatePassword(body.resetPassword);
    if (err) return fail(400, err);
    data.passwordHash = await hashPassword(body.resetPassword);
    data.mustChangePassword = false;
  }
  const role = (data.role as string) ?? target.role;
  if (role && role !== "RECEPTION") data.canAddLateGuests = role !== "STOCK";

  await prisma.user.update({ where: { id }, data });
  if (body.active === false || body.resetPassword) await prisma.session.deleteMany({ where: { userId: id } });

  const changes = Object.keys(data).filter((k) => k !== "passwordHash" && k !== "mustChangePassword");
  await audit({
    user: me,
    action: body.resetPassword
      ? `Restableció la contraseña de ${target.username}`
      : `Modificó el usuario ${target.username}`,
    entity: "user",
    entityId: id,
    details: { cambios: changes },
  });
  return ok();
});
