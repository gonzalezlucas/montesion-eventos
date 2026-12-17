"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-3xl font-semibold">Ocurrió un error</h1>
      <p className="max-w-md text-muted">No se pudo mostrar esta pantalla. Probá nuevamente; si se repite, enviá una captura de este mensaje.</p>
      <code className="max-w-xl rounded-lg bg-sand px-3 py-2 text-left text-xs break-all text-muted">
        {error.message || "Error desconocido"}{error.digest ? ` · ${error.digest}` : ""}
      </code>
      <div className="mt-2 flex gap-2">
        <button className="btn-primary" onClick={() => reset()}>Reintentar</button>
        <button className="btn-outline" onClick={() => window.location.reload()}>Recargar</button>
      </div>
    </div>
  );
}
