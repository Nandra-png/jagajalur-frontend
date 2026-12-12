# Perubahan desain sejak paket pertama (12 Des 2026)

Ganti berkas lama dengan yang ada di paket ini: PRD.md, docs/DESIGN.md, docs/prototipe/prototipe-jagajalur.css, docs/prototipe/prototipe-jagajalur.dc.html.

## 1. Font: paket 5 "Sempit tegas"
- Judul dan angka kunci: Archivo Narrow 600–700. Isi: Archivo 400–600. Kode, VAR, SHA-256: IBM Plex Mono.
- Semua dari Google Fonts, SIL OFL 1.1. Catat di docs/komponen.md.

## 2. Pemilih gerbang (`<PilihGerbang/>`) untuk lebih dari 20 gerbang
- Mengganti deretan tombol gunung. Tombol ringkas: titik level, nama gunung, "Gerbang · provinsi", panah di ujung kanan; di bawahnya "N gerbang · M perlu diperiksa".
- Dialog: desktop kotak 580 px di tengah atas, ponsel lembar dari bawah (maks 88%).
- Isi: kolom cari (gunung, gerbang, provinsi, kode), chip saringan berjumlah (Semua, Perlu diperiksa, Level II ke atas, Ada rombongan), "Terakhir dibuka" (3), daftar urut level tertinggi.
- Keyboard: ↑ ↓ Enter Esc. Fokus ke kolom cari saat dibuka, kembali ke tombol saat ditutup.
- Endpoint baru: `GET /api/gates`.

## 3. Gerbang tanpa garis jalur
- Jawaban utama "Garis jalur belum diunggah" + tombol unggah GPX (P1). Pita dan peta diganti keadaan kosong. Pilihan "Buka sampai…" disembunyikan.

## 4. Pita jalur versi satu lintasan (ganti total versi dua pita)
- Satu lintasan abu-abu 6 px dari gerbang ke puncak.
- Teal 6 px = bagian dibuka; merah solid 6 px = zona rekomendasi (digambar di atas teal); bulatan teal 16 px = batas dibuka; bulatan putih = titik penting.
- Tanpa kotak, tanpa garis miring.
- Label: "Nama km" satu baris di desktop; nama + km kecil dua baris di ≤600 px.
- Legenda: Dibuka, Zona rekomendasi, Batas dibuka.
- Kalimat fakta di bawah garis pemisah tipis (bukan kotak): merah bila beririsan, abu-abu bila tidak.
- Jarak dari kalimat "Dihitung dari…" ke lintasan: 22 px desktop, 14 px ponsel.

## 5. Efek 3D saat hover (`jj-3d`)
- Pola daisyUI hover-3d, ditulis ulang CSS biasa: pembungkus grid 3×3 + 8 `<div aria-hidden>` kosong setelah isi.
- Hanya di Kartu Rombongan, kotak QR, angka Dampak (isi tanpa tombol). Tidak di kartu papan.
- Miring maks 8°, angkat 2%, kilau di sisi kursor. Mati di layar sentuh dan saat reduced motion.

## 6. Tata letak dan jarak
- Skala jarak kelipatan 4. Antar kartu 16 px (ponsel) / 20 px (desktop). Padding kartu 16 / 20×22 px.
- Kepala kartu: judul mengisi sisa ruang, aksi di kanan, tidak pindah baris; judul pendek ("Rombongan 2").
- Baris status jawaban utama hanya berisi level (nama gunung sudah ada di tombol pemilih).
- Ponsel, kartu Keputusan: tombol pilihan 56 px; pilihan titik batas selebar kartu (nama kiri, "km · di dalam/luar zona" kanan, 52 px); jarak 20 px sebelum Simpan; baris rombongan 14 px.
- Dialog pemilih: baris 64 px, padding 12×14, jarak antarbaris 4 px, chip berjarak 18 px dari kolom cari.

## 7. Perbaikan bug di prototipe (jangan ditiru)
- Selektor CSS anak langsung (`> span`) untuk daftar Jejak dan baris rombongan; selektor turunan biasa ikut mengenai elemen bersarang.
- Fokus pemilih gerbang: jangan bergantung pada state sebelumnya; lacak status buka/tutup sendiri.

## 8. Catatan dari uji tampilan build kalian
- Kartu Rombongan: "data per" harus waktu data yang dibekukan saat kartu dibuat, bukan waktu data terbaru server.
- Format tanggal untuk pendaki: "12 Des 2026" (`Intl.DateTimeFormat('id-ID')`), bukan "2026-12-12".
