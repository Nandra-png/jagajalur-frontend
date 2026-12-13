/* JagaJalur handwritten Service Worker
 *
 * Two caches with different lifetimes:
 *   - CARD_CACHE ("jagajalur-cards") is NOT versioned. A card a party already opened
 *     must survive every deploy: it is the only thing they can read with no signal.
 *   - SHELL / STATIC are versioned and replaced on activate.
 *
 * Network-first everywhere: while online the user always gets fresh HTML; the cache
 * answers only when the network fails.
 */

const CACHE_VERSION = "jagajalur-v5";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const CARD_CACHE = "jagajalur-cards";

// Only static, non-personal assets are precached. "/kartu" is a dynamic page that
// lists sample card codes, so it is never precached.
const PRECACHE_URLS = ["/manifest.webmanifest", "/icon.svg"];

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
            // Never delete the card cache: it holds cards that must stay readable.
            .filter((k) => k !== CARD_CACHE && !k.startsWith(CACHE_VERSION))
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

const OFFLINE_PAGE_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mode Offline · JagaJalur</title><style>body{font-family:system-ui,sans-serif;background:#EDF1EE;color:#1C2A33;margin:0;padding:24px;line-height:1.55}.box{max-width:460px;margin:24px auto;background:#fff;border:2px solid #1C2A33;border-radius:14px;padding:20px}h1{margin:0 0 8px;font-size:24px}p{margin:8px 0}</style></head><body><div class="box"><h1>MODE OFFLINE</h1><p>Halaman ini belum tersimpan di perangkat dan server tidak terjangkau.</p><p>Sambungkan internet lalu muat ulang.</p></div></body></html>`;

const OFFLINE_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mode Offline · JagaJalur</title><style>body{font-family:system-ui,sans-serif;background:#EDF1EE;color:#1C2A33;margin:0;padding:24px;line-height:1.55}.box{max-width:460px;margin:24px auto;background:#fff;border:2px solid #1C2A33;border-radius:14px;padding:20px}h1{margin:0 0 8px;font-size:24px}p{margin:8px 0}</style></head><body><div class="box"><h1>MODE OFFLINE</h1><p>Kartu ini belum pernah dibuka saat perangkat terhubung sinyal.</p><p>Buka kembali halaman kartu saat sinyal tersedia agar tersimpan di perangkat.</p></div></body></html>`;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Map tiles (OpenFreeMap, AWS Terrarium DEM, EOX Sentinel-2): network only.
  if (MAP_TILE_HOSTS.has(url.hostname)) return;
  if (url.origin !== self.location.origin) return;

  // Never cache API responses: card data lives in IndexedDB with explicit timestamps.
  if (url.pathname.startsWith("/api/")) return;

  // Next.js static assets and icons: network-first, fall back to the cache.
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

  // Every other page navigation must still be handled. Without a branch here the
  // service worker answers nothing and the browser shows its own "This page couldn't
  // load", even though the server is fine. Network-first, cached shell as fallback.
  if (request.mode === "navigate") {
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
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response(OFFLINE_PAGE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        })
    );
    return;
  }

  // Card navigations: network-first, stored in the unversioned card cache.
  if (request.mode === "navigate" && url.pathname.startsWith("/k/")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CARD_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const exact = await caches.match(request);
          if (exact) return exact;
          // Never serve the card index under a card URL: that showed a list of
          // other people's cards instead of the card that was asked for.
          return new Response(OFFLINE_HTML, {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        })
    );
  }
});
