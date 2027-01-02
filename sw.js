const SHELL_CACHE = "sonido-shell-073b3a95";
const MEDIA_CACHE = "sonido-media-v1";
const MAX_MEDIA_ENTRIES = 60;
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./works.html",
  "./notes.html",
  "./films.html",
  "./music.html",
  "./movie.html",
  "./gallery.html",
  "./world.html",
  "./links.html",
  "./about.html",
  "./contact.html",
  "./offline.html",
  "./styles.css",
  "./css/works.css",
  "./css/notes.css",
  "./css/films.css",
  "./css/gallery-3d.css",
  "./css/films-deck.css",
  "./css/world.css",
  "./css/contact.css",
  "./css/links.css",
  "./css/movie.css",
  "./css/about.css",
  "./js/core.js",
  "./js/membrane.js",
  "./js/home-common.js",
  "./js/about.js",
  "./js/works.js",
  "./js/films-deck.js",
  "./js/films.js",
  "./js/gallery-3d.js",
  "./js/gallery.js",
  "./js/notes.js",
  "./js/movie.js",
  "./js/contact.js",
  "./js/orbital-game.js",
  "./world.js",
  "./data.js",
  "./assets/icon.svg",
  "./assets/icon-mark.svg",
  "./assets/apple-touch-icon.png",
  "./assets/icon-192.png",
  "./manifest.webmanifest",
];

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.slice(0, keys.length - maxEntries);
  await Promise.all(excess.map((req) => cache.delete(req)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  const allowed = new Set([SHELL_CACHE, MEDIA_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !allowed.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isAboutAsset = /\/assets\/about\//i.test(url.pathname);
  const isMediaAsset = !isAboutAsset && /\.(?:webp|png|jpe?g|gif|avif)$/i.test(url.pathname);
  const isDataScript = /(?:^|\/)data\.js$/i.test(url.pathname);
  const targetCache = isMediaAsset ? MEDIA_CACHE : SHELL_CACHE;

  // Network-First (no-cache ETag revalidation + 2000ms timeout fallback) for data.js so newly synced content appears on 1st load
  if (isDataScript) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req, { cache: "no-cache" })
          .then((res) => {
            if (res && res.ok && res.type === "basic") {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);

        if (!cached) return net;
        return new Promise((resolve) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve(cached);
            }
          }, 2000);
          net.then((res) => {
            clearTimeout(timer);
            if (!settled) {
              settled = true;
              resolve(res || cached);
            }
          });
          event.waitUntil(net);
        });
      })
    );
    return;
  }

  // Stale-While-Revalidate: serve cached shell/assets immediately while refreshing in background
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            caches
              .open(targetCache)
              .then((cache) => cache.put(req, copy))
              .then(() => (isMediaAsset ? trimCache(MEDIA_CACHE, MAX_MEDIA_ENTRIES) : undefined))
              .catch(() => {});
          }
          return res;
        })
        .catch(() =>
          cached || (req.mode === "navigate" ? caches.match("./offline.html") || caches.match("./index.html") : undefined)
        );

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      return networkFetch;
    })
  );
});
