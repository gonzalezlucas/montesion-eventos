"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, KeyRound, Power, UserCheck } from "lucide-react";
import { api, fDateTime } from "@/lib/client";
import { ROLES } from "@/lib/labels";
import { Field, Modal, Spinner, useToast, confirmDialog, cx } from "@/components/ui";

type U = { id: string; username: string; name: string; email: string | null; role: keyof typeof ROLES; canAddLateGuests: boolean; active: boolean; lastLoginAt: string | null; mustChangePassword: boolean };
const PERMS: Record<string, string> = {
  ADMIN: "Acceso completo, configuración y creación de usuarios.",
  ORGANIZER: "Crear eventos, editar invitados, importar archivos y gestionar fiestas.",
  RECEPTION: "Consultar invitados y registrar asistencias.",
  STOCK: "Sólo bebidas: ve los eventos, completa el salón desde el rancho y hace los conteos antes y después de la fiesta. No ve precios ni el resto del sistema.",
};

function genPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const arr = crypto.getRandomValues(new Uint32Array(10));
  let s = Array.from(arr, (n) => chars[n % chars.length]).join("");
  if (!/\d/.test(s)) s = s.slice(0, 9) + "7";
  return s;
}

export function UsersAdmin({ meId }: { meId: string }) {
  const [users, setUsers] = useState<U[] | null>(null);
  const [form, setForm] = useState<{ id?: string; username: string; name: string; email: string; role: U["role"]; canAddLateGuests: boolean; password: string } | null>(null);
  const [reset, setReset] = useState<{ u: U; password: string } | null>(null);
  const [err, setErr] = useState("");
  const toast = useToast();
  const load = useCallback(() => api<U[]>("/api/users").then(setUsers).catch((e) => toast("error", e.message)), [toast]);
  useEffect(() => { load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    try {
      if (form.id) await api(`/api/users/${form.id}`, { method: "PATCH", body: { name: form.name, email: form.email, role: form.role, canAddLateGuests: form.canAddLateGuests } });
      else await api("/api/users", { body: form });
      toast("ok", form.id ? "Usuario actualizado." : `Usuario creado. Contraseña inicial: ${form.password}`);
      setForm(null);
      load();
    } catch (x) {
      setErr((x as Error).message);
    }
  };
  const toggle = async (u: U) => {
    if (!confirmDialog(u.active ? `¿Desactivar a ${u.name}? Se cerrarán sus sesiones.` : `¿Activar a ${u.name}?`)) return;
    try {
      await api(`/api/users/${u.id}`, { method: "PATCH", body: { active: !u.active } });
      load();
    } catch (x) {
      toast("error", (x as Error).message);
    }
  };

  if (!users) return <div className="flex justify-center p-10"><Spinner /></div>;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-semibold">Usuarios</h1>
        <button className="btn-gold" onClick={() => { setErr(""); setForm({ username: "", name: "", email: "", role: "RECEPTION", canAddLateGuests: false, password: genPassword() }); }}><Plus className="size-4" /> Nuevo usuario</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Perfil</th><th className="hidden md:table-cell">Último inicio de sesión</th><th>Estado</th><th className="w-36"></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={cx(!u.active && "opacity-60")}>
                <td className="font-medium">{u.name}{u.email && <span className="block text-xs text-muted">{u.email}</span>}</td>
                <td>{u.username}</td>
                <td>{ROLES[u.role]}{u.role === "RECEPTION" && u.canAddLateGuests && <span className="block text-xs text-muted">+ último momento</span>}</td>
                <td className="hidden text-sm text-muted md:table-cell">{u.lastLoginAt ? fDateTime(u.lastLoginAt) : "Nunca"}</td>
                <td>{u.active ? <span className="badge bg-ok-soft text-ok">Activo</span> : <span className="badge bg-sand text-muted">Inactivo</span>}</td>
                <td className="text-right whitespace-nowrap">
                  <button className="btn-ghost btn-sm" title="Editar" onClick={() => { setErr(""); setForm({ id: u.id, username: u.username, name: u.name, email: u.email ?? "", role: u.role, canAddLateGuests: u.canAddLateGuests, password: "" }); }}><Pencil className="size-4" /></button>
                  <button className="btn-ghost btn-sm" title="Restablecer contraseña" onClick={() => { setErr(""); setReset({ u, password: genPassword() }); }}><KeyRound className="size-4" /></button>
                  {u.id !== meId && <button className="btn-ghost btn-sm" title={u.active ? "Desactivar" : "Activar"} onClick={() => toggle(u)}>{u.active ? <Power className="size-4 text-bad" /> : <UserCheck className="size-4 text-ok" />}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card grid gap-2 p-5 text-sm sm:grid-cols-3">
        {Object.entries(PERMS).map(([k, v]) => <div key={k}><div className="font-medium">{ROLES[k as U["role"]]}</div><div className="text-muted">{v}</div></div>)}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar usuario" : "Nuevo usuario"}>
        {form && (
          <form className="grid gap-4" onSubmit={save}>
            <Field label="Nombre y apellido"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Usuario" hint={form.id ? "El usuario no se puede modificar." : "Minúsculas, sin espacios. Ej.: recepcion1"}>
              <input className="input" required disabled={!!form.id} autoCapitalize="none" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} />
            </Field>
            <Field label="Email (opcional)"><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Perfil">
              <select className="input" value={form.role} disabled={form.id === meId} onChange={(e) => setForm({ ...form, role: e.target.value as U["role"] })}>
                {Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <span className="mt-1 block text-xs text-muted">{PERMS[form.role]}</span>
            </Field>
            {form.role === "RECEPTION" && (
              <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-[#a8834d]" checked={form.canAddLateGuests} onChange={(e) => setForm({ ...form, canAddLateGuests: e.target.checked })} /> Puede cargar invitados de último momento</label>
            )}
            {!form.id && (
              <Field label="Contraseña inicial" hint="Mínimo 8 caracteres, con letras y números. La persona puede cambiarla después desde Mi perfil.">
                <input className="input font-mono" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </Field>
            )}
            {err && <p className="text-sm text-bad">{err}</p>}
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary">Guardar</button></div>
          </form>
        )}
      </Modal>
      <Modal open={!!reset} onClose={() => setReset(null)} title="Restablecer contraseña">
        {reset && (
          <form className="grid gap-4" onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(`/api/users/${reset.u.id}`, { method: "PATCH", body: { resetPassword: reset.password } });
              toast("ok", `Contraseña restablecida para ${reset.u.name}.`);
              setReset(null);
              load();
            } catch (x) {
              setErr((x as Error).message);
            }
          }}>
            <p>Nueva contraseña para <strong>{reset.u.name}</strong>. Se cerrarán sus sesiones abiertas.</p>
            <input className="input font-mono" required value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} />
            {err && <p className="text-sm text-bad">{err}</p>}
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setReset(null)}>Cancelar</button><button className="btn-primary">Restablecer</button></div>
          </form>
        )}
      </Modal>
    </div>
  );
}
