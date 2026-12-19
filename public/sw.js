/* tije · TJ PULSE 3D Service Worker (PWA v3 — Safe for Next.js Turbopack HMR & Firebase Auth) */
const CACHE_VERSION = "tije-pwa-v3";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const PRECACHE_URLS = [
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/maplibre-gl-worker.mjs",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // CRITICAL: NEVER intercept any cross-origin request (Firebase Auth, firebaseapp.com,
  // Google OAuth, Firestore, MapLibre tiles, Google Fonts, etc.)
  if (url.origin !== self.location.origin) return;

  // CRITICAL: NEVER cache Next.js dev chunks on localhost (prevents stale Turbopack HMR module factory errors!)
  if (
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.pathname.startsWith("/_next/")
  ) {
    return;
  }

  // Never intercept Firebase auth helper paths or API routes
  if (
    url.pathname.startsWith("/__/auth") ||
    url.pathname.startsWith("/__/firebase") ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  // 1. Page navigations -> Network-First with Offline Fallback (skip /login auth redirects)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && url.pathname !== "/login") {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const offline = await caches.match("/offline.html");
          return offline || new Response("Offline", { status: 503 });
        })
    );
    return;
  }

  // 2. Heavy GTFS data, icons, pixel sprites, MapLibre worker & manifest -> Stale-While-Revalidate
  const isCacheableStatic =
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/sprites/") ||
    url.pathname === "/data/gtfs-corridors.json" ||
    url.pathname === "/maplibre-gl-worker.mjs" ||
    url.pathname === "/manifest.webmanifest";

  if (isCacheableStatic) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});

// Focus or open installed PWA when user taps a notification
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientsList) => {
        for (const client of clientsList) {
          if ("focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
