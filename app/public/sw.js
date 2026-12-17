// Service worker mínimo: permite instalar la app (PWA) sin guardar datos sensibles en caché.
// Las solicitudes siempre van al servidor; si no hay conexión, la interfaz lo indica.
const STATIC = "montesion-static-v1";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(["/logo.png", "/icon-192.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== STATIC).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname === "/logo.png" || url.pathname.startsWith("/icon-")) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
  }
});
