import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/tz";
import { ROLES } from "@/lib/labels";
import { PasswordForm } from "./PasswordForm";

export const metadata = { title: "Mi cuenta" };

export default async function Profile({ searchParams }: { searchParams: Promise<{ primer?: string }> }) {
  const me = await requirePageUser();
  const { primer } = await searchParams;
  const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  return (
    <div className="mx-auto grid max-w-lg gap-5">
      <h1 className="text-4xl font-semibold">Mi cuenta</h1>
      {(primer || me.mustChangePassword) && (
        <p className="rounded-xl bg-warn-soft px-4 py-3 text-warn">Por seguridad, elegí una contraseña personal antes de continuar.</p>
      )}
      <div className="card p-5">
        <dl className="grid grid-cols-[140px_1fr] gap-y-2">
          <dt className="text-muted">Nombre</dt><dd>{u.name}</dd>
          <dt className="text-muted">Usuario</dt><dd>{u.username}</dd>
          <dt className="text-muted">Perfil</dt><dd>{ROLES[u.role]}</dd>
          <dt className="text-muted">Último ingreso</dt><dd>{fmtDateTime(u.lastLoginAt)}</dd>
        </dl>
      </div>
      <div className="card p-5">
        <h2 className="mb-4 text-2xl font-semibold">Cambiar contraseña</h2>
        <PasswordForm redirectTo={me.role === "RECEPTION" ? "/asistencia" : "/"} />
      </div>
    </div>
  );
}
