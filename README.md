# JagaJalur Frontend

Progressive Web App untuk pengelola gerbang pendakian gunung. Menerjemahkan teks
rekomendasi PVMBG/MAGMA menjadi potongan jalur dalam kilometer, mencatat keputusan
pengelola, dan menerbitkan Kartu Rombongan yang tetap terbaca tanpa sinyal.

> Data gunung pada repo ini adalah **data contoh**. Aplikasi tidak memanggil MAGMA
> dan bukan kanal peringatan resmi PVMBG.

## Menjalankan

```bash
npm install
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

## Variabel lingkungan

| Nama | Wajib | Keterangan |
|---|---|---|
| `SESSION_SECRET` | ya | Kunci tanda tangan cookie sesi, ≥ 32 karakter |
| `PHONE_ENC_KEY` | ya | Kunci AES-256-GCM untuk nomor telepon, ≥ 16 karakter |
| `PHONE_HMAC_KEY` | ya | Kunci HMAC untuk sidik nomor telepon, ≥ 16 karakter |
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

- Sambungan ke backend/MAGMA: seluruh data berasal dari store contoh di `src/lib/store.ts`
- Unggah GPX (tombol dinonaktifkan)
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
