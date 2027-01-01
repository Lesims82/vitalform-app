const CACHE_NAME = "vitalform-pwa-v8";
const ASSETS = ["./", "./legal.html", "./fonts/archivo.woff2", "./fonts/archivo-display.woff2"];
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("vitalform-pwa-") && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Une seule copie par page, quels que soient les paramètres d'adresse (?cb=...)
function pageKey(url) {
  return url.origin + url.pathname.replace(/index\.html$/, "");
}

// Réseau d'abord, pour afficher la dernière version ; cache si le réseau est absent ou trop lent
async function handlePage(event) {
  const key = pageKey(new URL(event.request.url));
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(key);
  const network = fetch(event.request.url, { cache: "no-cache" }).then(async (response) => {
    if (response.status === 200) await cache.put(key, response.clone());
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  if (!cached) return network;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_TIMEOUT_MS));
  return Promise.race([network.then((r) => (r.ok ? r : cached), () => cached), timeout]);
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith(".woff2")) {
    event.respondWith(caches.match(url.href).then((cached) => cached || fetch(event.request)));
    return;
  }
  if (event.request.mode !== "navigate") return;
  event.respondWith(handlePage(event));
});
