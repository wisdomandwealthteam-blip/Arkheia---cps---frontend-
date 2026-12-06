/* Static shell only. Private/API requests and partial media always use the network. */
const CACHE_NAME = "arkheia-dve-shell-v2";
const SHELL_ASSETS = ["/", "/index.html", "/manifest.webmanifest", "/icon.svg", "/icon-maskable.svg"];
const NETWORK_ONLY_PREFIXES = ["/api/", "/risk/", "/billing/", "/health", "/ready"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("Range") || request.headers.has("Authorization") || request.destination === "video" || request.destination === "audio") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.search || NETWORK_ONLY_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;
  // No navigation responses are cached: a 404/private return must never poison Overview.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/index.html")));
    return;
  }
  // Only known shell assets and immutable Vite build assets are cache candidates.
  if (!SHELL_ASSETS.includes(url.pathname) && !url.pathname.startsWith("/assets/")) return;
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.status === 200 && !response.headers.has("Content-Range") && (response.type === "basic" || response.type === "default")) {
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone())).catch(() => {}));
    }
    return response;
  })));
});
