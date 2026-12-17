import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-cream px-4 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/api/logo" alt="Montesion" className="logo-img h-14 w-auto" />
      <h1 className="mt-4 text-3xl font-semibold">Página no encontrada</h1>
      <p className="text-muted">El enlace no existe o ya no está disponible.</p>
      <Link href="/" className="btn-outline mt-2">Ir al inicio</Link>
    </div>
  );
}
