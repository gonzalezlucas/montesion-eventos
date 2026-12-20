"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/client";
import { Spinner } from "@/components/ui";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ role: string; mustChangePassword: boolean }>("/api/auth/login", { body: { username, password } });
      window.location.href = r.mustChangePassword ? "/perfil?primer=1" : r.role === "RECEPTION" ? "/asistencia" : r.role === "STOCK" ? "/bebidas" : "/";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="block">
        <span className="label">Usuario</span>
        <input className="input" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
      </label>
      <label className="block">
        <span className="label">Contraseña</span>
        <div className="relative">
          <input className="input pr-11" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted" onClick={() => setShow((s) => !s)} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </label>
      {error && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      <button className="btn-primary mt-1 w-full" disabled={busy}>
        {busy ? <Spinner /> : "Ingresar"}
      </button>
    </form>
  );
}
