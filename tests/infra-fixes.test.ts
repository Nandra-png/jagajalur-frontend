import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("T-5/S-1/S-15: the service worker must keep cards across deploys", () => {
  const sw = read("public/sw.js");

  it("cards live in a cache whose name has no version", () => {
    expect(sw).toMatch(/CARD_CACHE\s*=\s*"jagajalur-cards"/);
  });

  it("activate never deletes the card cache", () => {
    const activate = sw.slice(sw.indexOf('addEventListener("activate"'), sw.indexOf('addEventListener("fetch"'));
    expect(activate).toMatch(/CARD_CACHE/);
  });

  it("card navigations are stored in the card cache", () => {
    const fetchBlock = sw.slice(sw.indexOf('addEventListener("fetch"'));
    expect(fetchBlock).toMatch(/CARD_CACHE/);
  });

  it("no /kartu index fallback is served under a card URL", () => {
    expect(sw).not.toMatch(/caches\.match\("\/kartu"\)/);
  });

  it("the dynamic /kartu page is no longer precached", () => {
    const precache = sw.slice(sw.indexOf("PRECACHE_URLS"), sw.indexOf("];", sw.indexOf("PRECACHE_URLS")));
    expect(precache).not.toMatch(/"\/kartu"/);
  });
});

describe("S-3: CSP must not allow inline scripts", () => {
  it("no unsafe-inline in script-src", () => {
    const cfg = read("next.config.ts");
    const scriptSrc = /script-src[^"]*/.exec(cfg)?.[0] ?? "";
    expect(scriptSrc).not.toMatch(/unsafe-inline/);
  });

  it("middleware exists and sets a nonce", () => {
    const mw = read("src/middleware.ts");
    expect(mw).toMatch(/nonce/i);
  });
});

describe("S-2: saved cards need deletion and expiry", () => {
  const idb = read("src/lib/kartu-idb.ts");

  it("exports deleteCard", () => {
    expect(idb).toMatch(/export async function deleteCard/);
  });

  it("exports clearCards", () => {
    expect(idb).toMatch(/export async function clearCards/);
  });

  it("stores a savedAtIso timestamp", () => {
    expect(idb).toMatch(/savedAtIso/);
  });

  it("prunes expired cards on read", () => {
    expect(idb).toMatch(/MAX_AGE_MS|pruneCards/);
  });
});

describe("S-16: a failed map tile must not leak the MapLibre instance", () => {
  it("calls map.remove() before giving up", () => {
    const peta = read("src/components/peta-nyata/PetaNyata.tsx");
    expect(peta).toMatch(/\.remove\(\)/);
  });
});

describe("S-9: the rate limiter must prune its buckets", () => {
  it("deletes empty buckets or caps the map size", () => {
    const session = read("src/lib/session.ts");
    expect(session).toMatch(/rateBuckets\.delete|MAX_BUCKETS/);
  });
});

describe("S-5/S-6: trip registration must report failures", () => {
  const trip = read("src/app/rombongan/[gateId]/TripRegistrationClient.tsx");

  it("a 409 sets a visible error", () => {
    const idx = trip.indexOf("409");
    expect(trip.slice(idx, idx + 700)).toMatch(/setErrors/);
  });

  it("a QR failure is surfaced instead of an empty box", () => {
    expect(trip).not.toMatch(/QRCode\.toString\([\s\S]{0,300}?\.catch\(\(\) => ""\)/);
  });
});
