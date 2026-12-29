// Guarda la interfaz para que abra rápido. Siempre pide la versión nueva al servidor primero.
const CACHE = "partes-v11";
const SHELL = ["./", "./index.html", "./app.css", "./app.js", "./config.js", "./icon-192.png", "./manifest.webmanifest"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))
    .then(() => c.add("./logo.png").catch(() => {}))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // "no-cache": revalida con GitHub en cada carga, así una versión nueva llega de inmediato
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => {
    const copia = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copia));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
