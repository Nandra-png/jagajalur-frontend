# Catatan Pemakaian Asisten AI · JagaJalur Frontend

Sesuai ketentuan PRD §0.6, berikut catatan pemakaian asisten AI dalam pengembangan frontend JagaJalur:

| Tanggal | Alat | Tujuan Penggunaan |
|---|---|---|
| 2026-12-12 | Antigravity (dengan skill `frontend-slicing`) | Perencanaan arsitektur frontend, slicing token desain (`tokens.css` & CSS Modules), pembangunan komponen domain (`Atribusi`, `StatusGunung`, `PitaJalur`, `TrailMap` berbasis MapLibre), implementasi seluruh layar (`/masuk`, `/papan/[gateId]`, `/rombongan/[gateId]`, `/k/[kode]`, `/a/[kode]`, `/dampak`), Service Worker + IndexedDB offline, serta BFF Route Handlers sementara sesuai kontrak PRD §7. |
| 2026-12-12 | Antigravity (dengan skill `frontend-slicing`) | Pembaruan UI mengikuti `CHANGELOG-desain.md`: pemilih gerbang modal/lembar bawah `<PilihGerbang/>` untuk 24 gerbang (`GET /api/gates`), `<PitaJalur/>` v2 satu lintasan solid tanpa garis miring, keadaan kosong gerbang tanpa GPX, efek 3D hover CSS murni (`Hover3D`) di Kartu/QR/Dampak, perbaikan jarak & selektor anak langsung, waktu data beku kartu, dan format tanggal lokal Indonesia (`12 Des 2026`). |
| 2026-12-12 | Antigravity (dengan skill `frontend-slicing`) | Pembaruan Kartu Rombongan (`/k/[kode]`) ke gaya tiket/pass (`max-width: 340px`, kepala gradasi teal berkontur, chip km, garis sobek berlekuk, kisi 2 kolom `<dl>`, rekomendasi utuh di `<details>`, kaki SHA-256 satu baris) di atas latar hijau gelap JagaJalur dengan animasi masuk sekali dan miring 3D berbasis Pointer Events + `requestAnimationFrame` untuk kursor dan layar sentuh. |
