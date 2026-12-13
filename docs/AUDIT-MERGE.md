# Hasil audit: FE `master` pasca-merge vs BE

Tanggal: 13 Desember 2026
FE: `~/kuliah/jagajalur-frontend`, `master` = `2d89f4e`
BE: `~/kuliah/jagajalur-backend`, `nimoja` = `c80199f`

---

## 1. Ringkasan

**`master` FE tidak bisa di-build.** Bukan soal endpoint kurang, bukan soal data
salah bentuk. Ada 17 file dengan syntax error karena merge `55f23e9` menempelkan
dua implementasi integrasi yang dikerjakan paralel, bukan menggabungkannya.

```
npx tsc --noEmit  ->  17 file error, 40 error
```

Yang bersih: `b12cd4a` (kepala branch `fix/audit-blok-1`, base dari merge itu)
`tsc` exit 0. Jadi kerusakan datang dari merge, bukan dari pekerjaan sebelumnya.

---

## 2. Penyebab

Dua pull request berangkat dari base yang sama (`a48f2b1`) dan sama-sama
membangun lapisan integrasi backend:

```
4a9b0b0  PR #1  feat/integrasi-frontend-backend   (kerja teman)
   |        src/lib/backend.ts, src/lib/upstream.ts, src/lib/backend-adapter.ts
   |        + /api/proxy/[...path]
   |
   |  b12cd4a  fix/audit-blok-1  (kerja kita)
   |        src/lib/backend/{client,adapt,source}.ts
   |
55f23e9  merge master into fix/audit-blok-1      <-- di sini rusak
2d89f4e  PR #2  merge ke master
```

`git merge-base --is-ancestor 4a9b0b0 b12cd4a` -> **TIDAK**. Artinya PR #1 belum
pernah masuk ke branch kita saat merge dikerjakan. Kedua sisi menambah file baru
dan mengubah 20 file yang sama, jadi git tidak punya dasar untuk menggabungkan isi
fungsi. Resolusinya menempelkan kedua versi berurutan di dalam satu fungsi.

Bukti pola (`src/app/api/gates/route.ts`):

```ts
  return NextResponse.json(          // versi kita
    { gates, total: gates.length, ... },
  const gates: GateSummary[] = [];   // versi teman, mulai di tengah return
  for (const id of GATE_IDS) { ... }
```

`src/app/a/[kode]/page.tsx` mendeklarasikan `const alert` dua kali, dan
`src/app/api/ack/[kode]/route.ts` punya `if (!alert) {` yang tidak pernah ditutup.

---

## 3. Dua lapisan integrasi yang bertabrakan

| | Kerja kita (dipakai) | Kerja teman (tidak dipakai) |
|---|---|---|
| Env | `BACKEND_URL` | `BACKEND_ORIGIN` (default `127.0.0.1:4000`) |
| Klien | `src/lib/backend/client.ts` | `src/lib/backend.ts` |
| Adapter | `src/lib/backend/adapt.ts` | `src/lib/backend-adapter.ts` |
| Sumber data | `src/lib/backend/source.ts` | panggilan langsung di tiap route |
| Cookie | `jj_session` diteruskan apa adanya | cookie perantara `jj_backend_session` |
| Proxy generik | tidak ada | `/api/proxy/[...path]` |

Yang penting: **setiap Route Handler sudah mengimpor `source.ts` kita**, dan
`sumber.ts` sudah memanggil setiap endpoint BE dengan bentuk data yang benar.
Jalur teman hanya dipakai di 2 tempat (`a/[kode]/page.tsx`, `ack/[kode]/route.ts`)
dan itu pun bercampur dengan jalur kita.

---

## 4. Kecocokan endpoint (diukur pada `b12cd4a`, versi bersih)

BE punya 17 route. FE memanggil:

| Endpoint BE | Dipanggil FE | Layar |
|---|---|---|
| `POST /api/auth/login` | ya | `/masuk` |
| `POST /api/auth/logout` | ya | keluar |
| `GET /api/session` | ya | identitas + hitungan |
| `GET /api/gates` | ya | daftar gerbang |
| `GET /api/gates/:id/board` | ya | `/papan/[gateId]` |
| `POST /api/gates/:id/checks` | ya | keputusan |
| `POST /api/gates/:id/trips` | ya | `/rombongan/[gateId]` |
| `POST /api/trips/:id/status` | ya | status rombongan |
| `GET /api/cards/:code` | ya | `/k/[kode]`, `/kartu` |
| `GET /api/cards/:code/status` | ya (opsional) | penanda kartu baru |
| `GET /api/ack/:code` | ya | `/a/[kode]` |
| `POST /api/ack/:code` | ya | konfirmasi darurat |
| `POST /api/alerts/:id/ack` | ya | konfirmasi dari papan |
| `GET /api/impact` | ya | `/dampak` |
| `GET /api/ops/health` | ya | kesehatan |
| `POST /api/gates/:id/trails` | **belum** | unggah GPX |
| `POST /api/gates/:id/notify-trips` | **belum** | kirim pesan darurat |

**Tidak ada endpoint yang dipanggil FE tapi tidak ada di BE.** Dua yang belum
dipakai adalah fitur yang memang belum ada di UI: unggah GPX (sedang dikerjakan
teman Anda) dan kirim pesan darurat ke rombongan.

Jadi jawaban atas "ada miss endpoint?" -> tidak ada. Yang rusak adalah hasil merge.

---

## 5. Cacat di jalur teman (kalau dipakai apa adanya)

Bukan alasan utama, tapi perlu dicatat karena akan jadi masalah di demo:

1. **Gate di-hardcode `[1, 2, 3]`.** `GATE_IDS` di `gates/route.ts` dan loop
   `for (const id of [1, 2, 3])` di `k/[kode]/page.tsx`. Gerbang baru tidak akan
   pernah muncul, dan gerbang milik org lain tetap diprobe.
2. **Mencocokkan gerbang lewat nama**, bukan `volcano_code` atau `gate.id`.
   Nama gerbang bisa sama antar organisasi.
3. **Tidak ada scoping organisasi** di jalur itu; ia bergantung pada cookie
   perantara yang tidak pernah diisi oleh alur login kita.
4. **Cookie ganda** `jj_session` + `jj_backend_session` untuk hal yang sama.

Kesimpulan: jalur kita yang harus menang, karena ia yang membaca
`GET /api/gates` (bukan menebak id) dan yang memakai `volcano.point`.

---

## 6. Yang saya usulkan

Kembalikan `src/` ke `b12cd4a` (versi yang lolos `tsc`, 86 test, dan e2e ke BE
lokal), lalu **jangan** buang kerja teman: tiga file miliknya tetap disimpan
sebagai referensi di branch `backup/master-broken-merge`.

Yang benar-benar berguna dari kerja teman dan layak diambil nanti, satu per satu,
dengan test:

- `BACKEND_ORIGIN` sebagai nama env alternatif (atau alias `BACKEND_URL`), supaya
  `.env` teman tetap jalan tanpa diedit.
- `/api/proxy/[...path]` kalau nanti butuh meneruskan endpoint yang belum punya
  handler khusus. Sekarang belum perlu: semua endpoint sudah punya handler.

Tidak saya ambil sekarang karena keduanya menambah permukaan baru tanpa
menyelesaikan masalah yang ada.

---

## 7. Status

| Item | Status |
|---|---|
| `master` FE build | **GAGAL** saat audit (17 file syntax error) |
| Endpoint FE -> BE | lengkap, tidak ada yang kurang |
| Data dipakai sesuai bentuk BE | ya, di jalur `source.ts` |
| FE jalan di atas BE lokal | terbukti di `b12cd4a`, belum di `master` |
| BE | bersih, `check-all.sh` 11/11, pytest 26, smoke semua lulus |

---

## 8. Yang dikerjakan

Atas keputusan pemilik repo, `src/` dikembalikan ke `b12cd4a`. Tiga file dan satu
direktori milik jalur teman dihapus dari `master` karena tidak ada yang
mengimpornya setelah Route Handler dipulihkan:

```
src/lib/backend.ts
src/lib/upstream.ts
src/lib/backend-adapter.ts
src/app/api/proxy/[...path]/route.ts
```

Semuanya tetap utuh di branch `backup/master-broken-merge`, jadi tidak ada yang
hilang. Commit: `16e088b`.

Hasil setelah dipulihkan dan diuji terhadap API lokal:

```
tsc --noEmit        bersih
eslint              bersih
vitest              86 test / 12 file lulus
next build          Compiled successfully
```

Uji hidup terhadap API di `127.0.0.1:4000`:

| Uji | Hasil |
|---|---|
| `POST /api/auth/login` | 200 |
| `GET /api/gates` | 200, tiga gerbang dengan nama gunung dan provinsi |
| `GET /api/papan/1`, `/papan/Ranupani` | 200, memuat Ranupani dan kontak darurat `0334-000-001` |
| `GET /api/gates/1/board` | 200, board lengkap (zona, potongan, strip, peta) |
| `POST /api/gates/1/checks` | 201, keputusan tersimpan |
| `POST /api/gates/1/trips` | 201, kartu terbit |
| `GET /k/<kode>` tanpa sesi | 200, memuat kode booking, Ranupani, kontak darurat |
| `GET /dampak`, `/kartu`, `/rombongan/1` | 200 |

Catatan bentuk data: `GET /api/gates/:id/board` mengembalikan objek dengan kunci
`gates` di dalamnya (daftar gerbang untuk pemilih), lalu `gate`, `rekomendasi`,
`strip`, `peta`, dan seterusnya. Itu disengaja, bukan daftar gerbang yang salah.

## 9. Yang belum diambil dari jalur teman

Kalau nanti dibutuhkan, ambil satu per satu dan sertakan test:

- `BACKEND_ORIGIN` sebagai alias `BACKEND_URL`, supaya `.env` yang sudah ada di
  mesin lain tidak perlu diedit.
- `/api/proxy/[...path]` bila suatu saat ada endpoint BE yang belum punya handler
  khusus. Sekarang belum perlu.

Keduanya tidak diambil sekarang karena menambah permukaan baru tanpa menyelesaikan
masalah yang ada.
