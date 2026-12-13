# Status remediasi audit pra-rilis

Laporan lengkap: `~/kuliah/AUDIT-PRA-RILIS.md`. Prompt kerja: `~/kuliah/PROMPT-PERBAIKAN.md`.
Berkas ini mencatat apa yang sudah dikerjakan, buktinya, dan apa yang sengaja tidak diubah.

Branch: `fix/audit-blok-1` · 12 commit di atas `a48f2b1` · belum di-push.

## Ringkasan

| Blok | Butir | Status |
|---|---|---|
| 1 — wajib | 1–6 | selesai |
| 2 — penting | 7–17 | selesai |
| 3 — sedang | 18–34 | selesai |
| 4 — menyusul | 35–39 | selesai, kecuali 30 (diterima, lihat bawah) |

## Gerbang verifikasi (dijalankan pada HEAD)

```
npx tsc -p tsconfig.json --noEmit    exit 0
npx eslint .                         exit 0
npx vitest run                       10 files, 63 tests passed
npx next build                       Compiled successfully
npm audit                            0 vulnerabilities (456 paket)
gitleaks detect --no-banner          no leaks (16 commit, 1,48 MB)
```

Rahasia di bundle klien sesudah build:

```
sandi-uji-demo                 0 file di .next/static/
jagajalur-dev-session-secret   0 file
jagajalur-dev-phone-enc-key    0 file
jagajalur-dev-phone-hmac-key   0 file
```

Setiap commit diuji sendiri (`git checkout <sha> && npx vitest run && tsc`), semuanya hijau:

```
1a0468f   4 lulus     d2ec679  23 lulus
c785f29   8 lulus     000cb6d  48 lulus
39fea0f  12 lulus     0d34f3d  63 lulus
16eff0c  16 lulus     209e414  63 lulus
a18e220  18 lulus     f4ebf98  63 lulus
c18dd63  23 lulus     f7a47fd  63 lulus
```

## Bukti runtime (build produksi, port 3101, sesudah dihentikan)

```
POST /api/auth/login             200   cookie __Host-jj_session
GET  /api/gates/SMR/board        200   dataSource="contoh", levelSimulated=false
GET  /api/impact (tanpa sesi)    401
POST /api/dev/sim (tanpa sesi)   401
POST /api/dev/sim (dengan sesi)  200
CSP header                       script-src 'self' 'nonce-…' 'strict-dynamic'
                                 script-src-attr 'none'; object-src 'none'
POST /api/ack ×11                404 ×10, lalu 429
POST /api/gates/SMR/trips        400 untuk 2026-02-31, tanggal lampau, durasi >30 hari
                                 409 untuk kode booking duplikat
```

## Butir yang tidak diubah apa adanya

**30 — kode kartu ditautkan di papan.** Kode kartu adalah token akses yang memang
tercetak pada QR dan dipegang rombongan; `/k/*` sengaja publik karena pendaki
memindainya tanpa akun, sedangkan papan sendiri mewajibkan sesi. Alasan ini
ditulis sebagai komentar di `GateBoardClient.tsx`. Kalau panitia menganggap kode
kartu harus dirahasiakan, perbaikannya adalah menambah sesi pada `/k/*` — itu
mengubah alur produk, jadi tidak saya lakukan sepihak.

## Yang tetap terbuka (bukan bagian audit ini)

1. **Frontend belum tersambung ke backend.** Seluruh data berasal dari
   `src/lib/store.ts`. Lihat bagian 5 laporan: ±900 baris adapter, 14 berkas.
2. **Kontrak FE↔BE berbeda** di 11 endpoint; `zone_id`/`poi_id` string vs integer,
   cookie sesi tidak kompatibel.
3. **Backend** masih punya dua celah yang belum ditutup: role tak pernah diperiksa
   (`routes.ts:52-56`) dan tidak ada scoping `org_id` (IDOR lintas organisasi).
4. **Peta 3D dan strip kartu** tidak punya sumber data di backend.