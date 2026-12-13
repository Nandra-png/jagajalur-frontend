# Daftar Komponen Open Source · JagaJalur Frontend

Dihasilkan oleh `node scripts/gen-komponen.mjs` dari `package.json` dan
`package-lock.json`. Jangan disunting manual: versi di sini adalah versi terpasang.
Baris bertanda ** berarti rentang di `package.json` berbeda dari versi terpasang.

Seluruh komponen runtime dan tipografi bersifat open source dengan lisensi jelas.

| Komponen | Versi terpasang | Sumber | Lisensi | Peran |
|---|---|---|---|---|
| `idb` | 8.0.4 | https://github.com/jakearchibald/idb | ISC | Penyimpanan IndexedDB untuk kartu offline |
| `lucide-react` | 1.91.0 | https://github.com/lucide-icons/lucide | ISC | Ikon garis |
| `maplibre-contour` | 0.2.0 | https://github.com/onthegomap/maplibre-contour | BSD-3-Clause | Kontur medan dari tile DEM |
| `maplibre-gl` | 5.24.1 | https://github.com/maplibre/maplibre-gl-js | BSD-3-Clause | Peta vektor zona dan jalur |
| `next` | 16.5.1 | https://github.com/vercel/next.js | MIT | Framework App Router & BFF Route Handlers |
| `qrcode` | 1.5.4 | https://github.com/soldair/node-qrcode | MIT | Generator QR Kartu Rombongan |
| `react` | 19.3.1 | https://github.com/facebook/react | MIT | Antarmuka deklaratif |
| `react-dom` | 19.3.1 | https://github.com/facebook/react | MIT | Renderer React untuk browser |
| `zod` | 4.6.7 | https://github.com/colinhacks/zod | MIT | Validasi skema input |

## Tipografi

| Komponen | Versi | Sumber | Lisensi | Peran |
|---|---|---|---|---|
| Archivo Narrow | Google Fonts | https://fonts.google.com/specimen/Archivo+Narrow | SIL OFL 1.1 | Tipografi judul dan angka kunci |
| Archivo | Google Fonts | https://fonts.google.com/specimen/Archivo | SIL OFL 1.1 | Tipografi isi |
| IBM Plex Mono | Google Fonts | https://fonts.google.com/specimen/IBM+Plex+Mono | SIL OFL 1.1 | Kode booking, nomor VAR, sidik SHA-256 |

## Data pihak ketiga

| Sumber | Lisensi | Peran |
|---|---|---|
| OpenStreetMap (jalur contoh Semeru, way 1539445397 + 303716883) | ODbL | Geometri jalur contoh di `public/data/` |
| OpenFreeMap | MIT | Gaya peta dasar |
| AWS Terrain Tiles (Mapzen) | CC-BY 4.0 | DEM untuk kontur dan hillshade |
| EOX Sentinel-2 cloudless | CC-BY-NC-SA 4.0 | Citra satelit opsional |
| MAGMA Indonesia, PVMBG | data publik | Sumber teks rekomendasi (data contoh di repo ini) |
