# JagaJalur Frontend

Progressive Web App untuk pengelola gerbang pendakian gunung. Menerjemahkan teks
rekomendasi PVMBG/MAGMA menjadi potongan jalur dalam kilometer, mencatat keputusan
pengelola, dan menerbitkan Kartu Rombongan yang tetap terbaca tanpa sinyal.

> Dengan `BACKEND_URL` kosong, data gunung berasal dari **data contoh** di memori.
> Aplikasi tidak memanggil MAGMA sendiri dan bukan kanal peringatan resmi PVMBG.

## Menjalankan

Step-by-step lengkap untuk macOS, Linux dan Windows, dengan penjelasan tiap file
dan catatan untuk AI agent: **`docs/setup-and-running.md`**.

```bash
npm ci
cp .env.example .env.local     # lalu isi nilainya
npm run dev                    # http://localhost:3000
```

Aplikasi **menolak berjalan** tanpa `SESSION_SECRET`, `PHONE_ENC_KEY`, dan
`PHONE_HMAC_KEY`. Itu disengaja: nilai cadangan yang tertulis di repo sama dengan
kunci yang dipublikasikan.

Buat nilai acak:

```bash
openssl rand -base64 48   # SESSION_SECRET  (minimal 32 karakter)
openssl rand -base64 32   # PHONE_ENC_KEY   (minimal 16 karakter)
openssl rand -base64 32   # PHONE_HMAC_KEY  (minimal 16 karakter)
```

## Dua sumber data

| `BACKEND_URL` | Yang menjawab |
|---|---|
| kosong | `src/lib/store.ts`, data contoh di memori |
| `http://127.0.0.1:4000` | API Fastify di repo `jagajalur-backend` |

Dengan `BACKEND_URL` terisi, semua layar dan Route Handler membaca API. Browser
tetap hanya bicara ke origin ini: cookie sesi diteruskan server-side, jadi CORS
tetap mati.

```bash
# terminal 1 — backend
cd ../jagajalur-backend && bash scripts/dev-backend.sh

# terminal 2 — frontend
BACKEND_URL=http://127.0.0.1:4000 npm run dev
```

Akun demo ada di database backend (`org_user`), bukan di repo ini. Login
diteruskan ke `POST /api/auth/login` milik API, lalu cookie-nya disalin ke origin
frontend.

## Variabel lingkungan

| Nama | Wajib | Keterangan |
|---|---|---|
| `SESSION_SECRET` | ya | Kunci tanda tangan cookie sesi, ≥ 32 karakter |
| `PHONE_ENC_KEY` | ya | Kunci AES-256-GCM untuk nomor telepon, ≥ 16 karakter |
| `PHONE_HMAC_KEY` | ya | Kunci HMAC untuk sidik nomor telepon, ≥ 16 karakter |
| `BACKEND_URL` | tidak | Alamat API; kosong = pakai data contoh |
| `DEMO_MODE` | tidak | `1` mengaktifkan `/api/dev/sim` (tetap butuh sesi) |
| `TRUSTED_PROXY` | tidak | `1` hanya bila berjalan di belakang reverse proxy yang menulis `X-Forwarded-For` |

## Perintah

```bash
npm run dev        # server pengembangan
npm run build      # build produksi
npm run start      # jalankan hasil build
npm run lint       # eslint
npm test           # vitest
```

## Struktur

```
src/
├── app/
│   ├── (halaman)  masuk, papan, rombongan, k, a, kartu, dampak
│   └── api/       Route Handlers: auth, gates, trips, cards, ack, alerts, impact, ops
├── components/    domain, kartu, peta, peta-nyata, ui
├── lib/           session, crypto, store, format, geo, kartu-idb, trip-dates
└── middleware.ts  CSP nonce per request
public/
├── sw.js          service worker (cache kartu tanpa versi)
└── data/          GeoJSON jalur contoh
```

## Status fitur

Sudah jalan:

- Papan keputusan gerbang: level, teks rekomendasi utuh, pita jalur, potongan km
- Keputusan `buka_penuh` / `buka_sampai` / `tutup`, terikat pada rekomendasi yang dibaca
- Registrasi rombongan + Kartu Rombongan (QR, hash isi, simpan offline)
- Konfirmasi pesan darurat, halaman dampak, ops/health
- Service worker: kartu tetap terbuka tanpa sinyal, kedaluwarsa 7 hari

Belum ada:

- Halaman dampak dan ops/health memakai hitungan dari daftar gerbang; API belum
  punya endpoint yang bentuknya sama untuk keduanya
- Unggah GPX dari UI (endpoint `POST /api/gates/:id/trails` sudah ada di API)
- Pengiriman SMS nyata

## Simulasi

```bash
node scripts/sim.mjs reco SMR --radius-km 8
node scripts/sim.mjs level SMR 4
node scripts/sim.mjs stale on
node scripts/sim.mjs reset
```

Butuh `DEMO_MODE=1` **dan** sesi pengelola yang aktif.

## Lisensi

MIT, lihat `LICENSE`. Daftar komponen dan lisensinya ada di `docs/komponen.md`.
