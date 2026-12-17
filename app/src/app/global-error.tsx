"use client";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="es-AR" translate="no">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 32, textAlign: "center" }}>
        <h1>Ocurrió un error</h1>
        <p>Recargá la página. Si se repite, enviá una captura de este mensaje.</p>
        <code style={{ fontSize: 12, color: "#777", wordBreak: "break-all" }}>
          {error.message}{error.digest ? ` · ${error.digest}` : ""}
        </code>
        <p><button onClick={() => window.location.reload()}>Recargar</button></p>
      </body>
    </html>
  );
}
