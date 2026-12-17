const CACHE_NAME = "sovereign-generals-shell-v2";
const APP_SHELL = [
  "./",
  "./index.html",
  "./privacy.html",
  "./css/style.css",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./ad-config.json",
  "./assets/earth_equal_earth.jpg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./js/main.js",
  "./js/hex.js",
  "./js/world.js",
  "./js/camera.js",
  "./js/audio.js",
  "./js/monetization.js",
  "./js/live_sync_browser.js",
  "./js/render/map.js",
  "./js/sim/engine.js",
  "./js/ui/panels.js",
  "./js/ui/almanac.js",
  "./js/ui/tutorial.js",
  "./js/ui/certificate.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for live data JSON & scripts so fresh deploys and 6h feeds take effect immediately
  const isNetworkFirst =
    url.pathname.includes("/data/") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith("ad-config.json") ||
    req.mode === "navigate";

  if (isNetworkFirst) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  // Cache-first for heavy raster / icons with background refresh fallback
  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => null);
          }
          return res;
        })
    )
  );
});
