import { Credit } from "@/components/Credit";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";
export const metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  const u = await getSessionUser();
  if (u) redirect(u.role === "RECEPTION" ? "/asistencia" : "/");
  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-cream px-4 py-10">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/api/logo" alt="Montesion" className="logo-img mx-auto h-20 w-auto" />
          <p className="mt-3 text-xs tracking-[0.3em] text-muted uppercase">Gestión de eventos</p>
        </div>
        <div className="card p-6 sm:p-7">
          <h1 className="mb-5 text-center text-3xl font-semibold">Iniciar sesión</h1>
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-muted">Acceso exclusivo para personal de Montesion Eventos.</p>
        <Credit className="mt-2 text-center" />
      </div>
    </div>
  );
}
