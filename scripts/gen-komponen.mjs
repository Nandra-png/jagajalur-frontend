#!/usr/bin/env node
/**
 * Regenerate docs/komponen.md from package.json + package-lock.json so the
 * declared version, the installed version, and the licence can never drift apart.
 *
 *   node scripts/gen-komponen.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));

/** Licences read from each package's own manifest, with a fallback for the ones
 *  that ship no licence field. */
const LICENCE_FALLBACK = {
  next: "MIT",
  react: "MIT",
  "react-dom": "MIT",
  "maplibre-gl": "BSD-3-Clause",
  "maplibre-contour": "BSD-3-Clause",
  "lucide-react": "ISC",
  qrcode: "MIT",
  idb: "ISC",
  zod: "MIT",
};

const ROLE = {
  next: "Framework App Router & BFF Route Handlers",
  react: "Antarmuka deklaratif",
  "react-dom": "Renderer React untuk browser",
  "maplibre-gl": "Peta vektor zona dan jalur",
  "maplibre-contour": "Kontur medan dari tile DEM",
  "lucide-react": "Ikon garis",
  qrcode: "Generator QR Kartu Rombongan",
  idb: "Penyimpanan IndexedDB untuk kartu offline",
  zod: "Validasi skema input",
};

const SOURCE = {
  next: "https://github.com/vercel/next.js",
  react: "https://github.com/facebook/react",
  "react-dom": "https://github.com/facebook/react",
  "maplibre-gl": "https://github.com/maplibre/maplibre-gl-js",
  "maplibre-contour": "https://github.com/onthegomap/maplibre-contour",
  "lucide-react": "https://github.com/lucide-icons/lucide",
  qrcode: "https://github.com/soldair/node-qrcode",
  idb: "https://github.com/jakearchibald/idb",
  zod: "https://github.com/colinhacks/zod",
};

function installedVersion(name) {
  return lock.packages[`node_modules/${name}`]?.version ?? "?";
}

function licenceOf(name) {
  const entry = lock.packages[`node_modules/${name}`];
  return entry?.license ?? LICENCE_FALLBACK[name] ?? "lihat paket";
}

const rows = Object.keys(pkg.dependencies)
  .sort()
  .map((name) => {
    const declared = pkg.dependencies[name];
    const installed = installedVersion(name);
    const drift = declared.replace(/^[^\d]*/, "") !== installed ? " **" : "";
    return `| \`${name}\` | ${installed}${drift} | ${SOURCE[name] ?? "-"} | ${licenceOf(name)} | ${ROLE[name] ?? "-"} |`;
  });

const fonts = [
  ["Archivo Narrow", "Google Fonts", "https://fonts.google.com/specimen/Archivo+Narrow", "SIL OFL 1.1", "Tipografi judul dan angka kunci"],
  ["Archivo", "Google Fonts", "https://fonts.google.com/specimen/Archivo", "SIL OFL 1.1", "Tipografi isi"],
  ["IBM Plex Mono", "Google Fonts", "https://fonts.google.com/specimen/IBM+Plex+Mono", "SIL OFL 1.1", "Kode booking, nomor VAR, sidik SHA-256"],
].map(([n, v, s, l, r]) => `| ${n} | ${v} | ${s} | ${l} | ${r} |`);

const out = `# Daftar Komponen Open Source · JagaJalur Frontend

Dihasilkan oleh \`node scripts/gen-komponen.mjs\` dari \`package.json\` dan
\`package-lock.json\`. Jangan disunting manual: versi di sini adalah versi terpasang.
Baris bertanda ** berarti rentang di \`package.json\` berbeda dari versi terpasang.

Seluruh komponen runtime dan tipografi bersifat open source dengan lisensi jelas.

| Komponen | Versi terpasang | Sumber | Lisensi | Peran |
|---|---|---|---|---|
${rows.join("\n")}

## Tipografi

| Komponen | Versi | Sumber | Lisensi | Peran |
|---|---|---|---|---|
${fonts.join("\n")}

## Data pihak ketiga

| Sumber | Lisensi | Peran |
|---|---|---|
| OpenStreetMap (jalur contoh Semeru, way 1539445397 + 303716883) | ODbL | Geometri jalur contoh di \`public/data/\` |
| OpenFreeMap | MIT | Gaya peta dasar |
| AWS Terrain Tiles (Mapzen) | CC-BY 4.0 | DEM untuk kontur dan hillshade |
| EOX Sentinel-2 cloudless | CC-BY-NC-SA 4.0 | Citra satelit opsional |
| MAGMA Indonesia, PVMBG | data publik | Sumber teks rekomendasi (data contoh di repo ini) |
`;

writeFileSync(path.join(root, "docs/komponen.md"), out);
console.log(`docs/komponen.md ditulis: ${rows.length} paket, ${fonts.length} font.`);
