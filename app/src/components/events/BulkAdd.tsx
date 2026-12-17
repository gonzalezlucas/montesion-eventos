"use client";

import { useMemo, useState } from "react";
import { applyMapping, detectMapping } from "@/lib/interpret";
import { Modal } from "@/components/ui";

/** Carga múltiple: pegar desde Excel/WhatsApp, una persona por línea. */
export function BulkAdd({
  open, onClose, hasTables, onSubmit,
}: { open: boolean; onClose: () => void; hasTables: boolean; onSubmit: (rows: { firstName: string; lastName: string; tableNumber: number | null }[]) => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => {
    const table = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => (l.includes("\t") ? l.split("\t") : l.includes(";") ? l.split(";") : [l]).map((c) => c.trim()));
    if (!table.length) return [];
    const m = detectMapping(table);
    if (m.headerRow == null && table.every((r) => r.length === 1)) {
      m.first = m.last = null;
      m.full = 0;
    }
    return applyMapping(table, m).map((r) => ({ ...r, tableNumber: hasTables ? r.tableNumber : null }));
  }, [text, hasTables]);
  const valid = rows.filter((r) => r.firstName && r.lastName);
  return (
    <Modal open={open} onClose={onClose} title="Carga múltiple" wide
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn-primary" disabled={!valid.length || busy} onClick={async () => {
          setBusy(true);
          try {
            await onSubmit(valid.map(({ firstName, lastName, tableNumber }) => ({ firstName, lastName, tableNumber })));
            setText("");
            onClose();
          } finally {
            setBusy(false);
          }
        }}>
          Agregar {valid.length} invitados
        </button>
      </>}>
      <p className="mb-3 text-sm text-muted">
        Pegá un invitado por línea. Formatos aceptados: «Apellido, Nombre», «Nombre Apellido»{hasTables ? ", columnas copiadas de Excel (Apellido · Nombre · Mesa) o títulos como «Mesa 3» seguidos de sus invitados" : " o columnas copiadas de Excel (Apellido · Nombre)"}.
      </p>
      <textarea className="input min-h-48 font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)}
        placeholder={hasTables ? "Mesa 1\nGonzález, Agustín\nFernández, María\nMesa 2\nPérez, Juan" : "González, Agustín\nFernández, María"} />
      {rows.length > 0 && (
        <div className="mt-3 max-h-60 overflow-auto rounded-xl border border-line">
          <table className="table-base text-sm">
            <thead><tr><th>Apellido</th><th>Nombre</th>{hasTables && <th>Mesa</th>}<th></th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={r.issue ? "bg-warn-soft/50" : ""}>
                  <td>{r.lastName}</td><td>{r.firstName}</td>{hasTables && <td>{r.tableNumber ?? "—"}</td>}
                  <td className="text-xs text-warn">{r.issue === "Falta el nombre" || r.issue === "Falta el apellido" ? `${r.issue} (se omitirá)` : r.issue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
