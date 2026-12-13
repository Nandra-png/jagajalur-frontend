/* JagaJalur handwritten Service Worker (PRD §3 & §8)
 * Caches /k/* card shell, static JS/CSS/fonts, and manifest so Kartu Rombongan
 * remains readable offline (including airplane mode after closing browser).
 * Uses network-first with cache fallback so updates (including dev CSS/JS)
 * apply immediately while online and work reliably when offline.
 */

const CACHE_VERSION = "jagajalur-v3";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;

const PRECACHE_URLS = [
  "/manifest.webmanifest",
  "/icon.svg",
  "/kartu",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" }))
          )
        )
      )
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
            .filter((k) => !k.startsWith(CACHE_VERSION))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

const MAP_TILE_HOSTS = new Set([
  "tiles.openfreemap.org",
  "s3.amazonaws.com",
  "tiles.maps.eox.at",
]);

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Map tiles (OpenFreeMap, AWS Terrarium DEM, EOX Sentinel-2): strictly network-only, never precached
  if (MAP_TILE_HOSTS.has(url.hostname)) return;
  if (url.origin !== self.location.origin) return;

  // Never cache API responses in SW (card data is stored in IndexedDB with explicit timestamps)
  if (url.pathname.startsWith("/api/")) return;

  // Network-first with cache fallback for Next.js static assets & icons
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Network-first with cached shell fallback for /k/* and /kartu navigations
  if (
    request.mode === "navigate" &&
    (url.pathname.startsWith("/k/") || url.pathname === "/kartu")
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const exact = await caches.match(request);
          if (exact) return exact;
          const fallbackShell = await caches.match("/kartu");
          if (fallbackShell) return fallbackShell;
          return new Response(
            `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mode Offline · JagaJalur</title><style>body{font-family:system-ui,sans-serif;background:#EDF1EE;color:#1C2A33;margin:0;padding:24px;line-height:1.55}.box{max-width:460px;margin:24px auto;background:#fff;border:2px solid #1C2A33;border-radius:14px;padding:20px}h1{margin:0 0 8px;font-size:24px}p{margin:8px 0}</style></head><body><div class="box"><h1>MODE OFFLINE</h1><p>Kartu ini belum pernah dibuka saat perangkat terhubung sinyal.</p><p>Buka kembali halaman kartu saat sinyal tersedia agar tersimpan di perangkat.</p></div></body></html>`,
            {
              status: 200,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        })
    );
  }
});
