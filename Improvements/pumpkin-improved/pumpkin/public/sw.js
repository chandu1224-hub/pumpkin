// Pumpkin service worker
// Scope: make the app installable and keep the last-loaded shell available offline.
// Deliberately conservative: it never touches cross-origin requests (Supabase REST/Realtime,
// the YouTube IFrame API, the native app's remote API host) or /api/* calls, so live data,
// realtime sockets, and song search are always fetched fresh from the network.

const CACHE_NAME = "pumpkin-cache-v1";
const APP_SHELL_URL = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.add(APP_SHELL_URL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

function isCacheableStatic(request) {
  return ["script", "style", "image", "font"].includes(request.destination);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin GET requests; let everything else (Supabase, YouTube, /api/*,
  // the native app's remote host, POST/PATCH calls) go straight to the network untouched.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Navigations: try the network first so people always see the latest build when online,
  // and fall back to the cached shell so the app still opens while offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(APP_SHELL_URL, copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match(APP_SHELL_URL))
    );
    return;
  }

  // Static assets: stale-while-revalidate for speed, with a background refresh.
  if (isCacheableStatic(request)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const network = fetch(request)
            .then((response) => {
              if (response && response.ok) cache.put(request, response.clone());
              return response;
            })
            .catch(() => cached);
          return cached || network;
        })
      )
    );
  }
});
