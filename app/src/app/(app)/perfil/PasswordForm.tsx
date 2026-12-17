"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { Field, Spinner, useToast } from "@/components/ui";

export function PasswordForm({ redirectTo }: { redirectTo: string }) {
  const [v, setV] = useState({ current: "", next: "", repeat: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <form className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault();
      setErr("");
      if (v.next !== v.repeat) return setErr("Las contraseñas nuevas no coinciden.");
      setBusy(true);
      try {
        await api("/api/auth/password", { body: { current: v.current, next: v.next } });
        toast("ok", "Contraseña actualizada.");
        setTimeout(() => (window.location.href = redirectTo), 600);
      } catch (x) {
        setErr((x as Error).message);
        setBusy(false);
      }
    }}>
      <Field label="Contraseña actual"><input className="input" type="password" autoComplete="current-password" required value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} /></Field>
      <Field label="Nueva contraseña" hint="Al menos 8 caracteres, con letras y números."><input className="input" type="password" autoComplete="new-password" required value={v.next} onChange={(e) => setV({ ...v, next: e.target.value })} /></Field>
      <Field label="Repetir nueva contraseña"><input className="input" type="password" autoComplete="new-password" required value={v.repeat} onChange={(e) => setV({ ...v, repeat: e.target.value })} /></Field>
      {err && <p className="text-sm text-bad">{err}</p>}
      <button className="btn-primary" disabled={busy}>{busy ? <Spinner /> : "Guardar contraseña"}</button>
    </form>
  );
}
