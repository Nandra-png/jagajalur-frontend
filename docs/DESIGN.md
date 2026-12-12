# DESIGN.md · JagaJalur PWA

## 1. Tema visual
Topographic editorial, kontras tinggi untuk luar ruangan. Kepadatan seimbang: papan pengelola padat dan bisa dipindai, kartu rombongan lega dengan huruf besar. Status selalu didahulukan, karena pengguna memutuskan buka/tutup jalur dalam kondisi lapangan.

## 2. Warna dan peran
| Token | Hex | Peran |
|---|---|---|
| canvas | #EDF1EE | latar utama |
| canvas-2 | #E1E8E3 | latar sekunder, chip |
| surface | #F7F9F7 | permukaan kartu |
| hairline | #C3CEC8 | garis halus |
| ink | #1C2A33 | teks utama |
| ink-2 | #4A5A63 | teks sekunder |
| primary | #0F6B70 | satu-satunya aksen: tombol utama, fokus, tab aktif |
| trail | #2F6688 | garis jalur di peta |
| l1 / l2 / l3 / l4 | #3B8A57 / #C9971F / #D46A22 / #BE2E28 | penanda status resmi (selalu disertai label teks) |
| stale | #9AA8AF | data basi |
| danger | #BE2E28 | zona di peta, banner darurat |

Warna level hanya dipakai sebagai bar/titik; teks label tetap ink agar kontras lolos.

## 3. Tipografi
Paket 5 "Sempit tegas": Archivo Narrow (judul, angka kunci; 600–700), Archivo (isi; 400–600), IBM Plex Mono (kode booking, nomor VAR, SHA-256). Semua dari Google Fonts, lisensi SIL OFL 1.1, wajib dicantumkan di daftar komponen (A8).
| Peran | Ukuran | Berat | LH |
|---|---|---|---|
| display (h1 desktop) | 44 | 700 | 1.1 |
| h1 mobile | 34 | 700 | 1.1 |
| h2 | 26 | 700 | 1.1 |
| h3 / card-title | 21 | 600 | 1.1 |
| angka cek jalur | 28 | 700 | 1.1 |
| body | 16 | 400 | 1.55 |
| small | 14 | 400 | 1.5 |
| label | 13 | 500 | 1.5 |

## 4. Komponen
- Tombol primer (teal terisi) dan sekunder (surface + hairline), tinggi 48 px; tombol kecil 44 px; tautan teks bergaris bawah.
- Input 48 px, label terlihat, galat di bawah field, fokus cincin teal 3 px.
- Kartu: radius 14, bayangan hairline 1 px. Radio keputusan berbentuk kartu 52 px.
- `<StatusGunung>`: bar warna level + label resmi utuh, varian basi abu-abu.
- `<Atribusi>`: di setiap layar yang menampilkan data gunung.
- Banner: darurat (merah penuh), perlu diperiksa (kuning), berlaku (teal muda), offline (ink).
- **Pita jalur** (elemen khas): SATU lintasan abu-abu 6 px dari gerbang (km 0) ke puncak. Bagian dibuka = garis teal 6 px di atasnya; zona rekomendasi = garis merah solid 6 px di lintasan yang sama (tanpa kotak, tanpa garis miring), digambar di atas teal; ujung bagian dibuka ditandai bulatan teal 16 px ("Batas dibuka"). Titik penting = bulatan putih bertepi. Label di bawah: nama + km (satu baris di desktop, dua baris di ponsel). Legenda kecil (Dibuka, Zona rekomendasi) dan satu kalimat fakta di bawah garis pemisah tipis. Dipakai di papan dan kartu.
- Kutipan rekomendasi: blok dengan garis kiri ink 3 px; nomor VAR dan tanggal sebagai baris meta berikon.
- Efek 3D saat hover (pola daisyUI hover-3d, CSS biasa): hanya untuk kartu TANPA tombol di dalamnya, yaitu Kartu Rombongan, kotak QR, dan angka Dampak. Miring maks 8° (angka Dampak 60% dari itu), terangkat 2%, kilau lembut di sisi kursor, 0,5 s. Mati di layar sentuh (`hover: none`) dan saat `prefers-reduced-motion`. Tidak dipakai di kartu papan yang berisi tombol.
- Kartu Rombongan (`/k/[kode]`): halaman berlatar hijau gelap (gradasi radial #14625F → #072C2E) supaya perhatian jatuh ke kartu putih. Kartu masuk sekali saat dibuka (naik 28 px + memudar, 0,7 s), lalu miring mengikuti posisi jari atau kursor lewat Pointer Events (maks 7°, kilau di titik sentuh, kembali datar saat dilepas). `touch-action: pan-y` supaya gulir vertikal tetap jalan. Mati saat `prefers-reduced-motion`. Teks di dalam kartu tetap warna ink; teks di luar kartu terang (#E6F0EE / #A9C2BD).
- Kartu Rombongan bergaya tiket (`.jj-pass`, lebar maks 340 px): kepala hijau teal bergradasi dengan garis kontur tipis, label "Kartu Rombongan", kode kartu, nama gerbang + gunung, chip status putih; badan: "Keputusan gerbang" + keputusan besar (28 px) dengan chip km, pita jalur ringkas; garis sobek putus-putus dengan dua lekukan; kisi 2 kolom (Rombongan, Jumlah, Data per, Kontak darurat); rekomendasi resmi dalam `<details>` yang bisa dibuka (teks utuh tetap tersimpan offline); kaki SHA-256 satu baris.
- Pemilih gerbang: tombol ringkas + dialog cari (desktop di tengah atas, ponsel lembar bawah) dengan chip saringan berjumlah, "Terakhir dibuka", urut level tertinggi; navigasi keyboard ↑ ↓ Enter Esc.
- Navigasi: 4 rute (Papan, Rombongan, Kartu, Dampak) dengan ikon garis Lucide; Masuk dan Konfirmasi dibuka dari alurnya. Kontrol demo dalam satu menu "Demo" bergaris putus-putus agar jelas bukan fitur produk.

## 5. Tata letak
Skala jarak kelipatan 4: 4, 8, 12, 16, 20, 24, 32. Lebar konten maks 1240 px.
- Antar kartu/bagian: 16 px (ponsel), 20 px (≥1024 px). Padding halaman 16 px (ponsel), 24/32 px (desktop).
- Padding kartu: 16 px (ponsel), 20×22 px (desktop); kartu jawaban utama 18 px / 24 px.
- Di dalam kartu: judul → isi 12 px; blok → blok 12–16 px; pilihan keputusan berjarak 8 px; catatan kaki 12 px di bawah tombol.
- Baris daftar: 12 px atas-bawah dengan garis pemisah; ikon dan teksnya tidak boleh terpisah baris.
- Kepala kartu: judul mengisi sisa ruang, aksi di kanan, tidak pindah baris. Judul dibuat pendek agar muat di 390 px.
- Papan desktop: grid 7/5 dengan jarak 20 px (kiri jawaban + peta, kanan rekomendasi + keputusan + rombongan). Ponsel: satu kolom, urutan jawaban → rekomendasi → keputusan → rombongan → peta.
- Tombol pemilih gerbang selebar layar di ponsel, minimal 300 px di desktop.

## 6. Kedalaman
Hanya dua level: hairline 1 px (kartu) dan bayangan toast. Kartu Rombongan memakai garis tepi ink 2 px agar terbaca di bawah matahari.

## 7. Boleh dan jangan
- Boleh: teks resmi utuh, waktu data di setiap layar, label SIMULASI pada data rekaan.
- Jangan: kata "aman", "diprediksi", "akan terjadi"; saran keputusan dari sistem; logo PVMBG/Badan Geologi/ESDM; status berwarna tanpa label teks; data basi tampil seolah terkini.

## 8. Responsif
Basis mobile 390 px (diuji sampai 360). ≥1024 px: navigasi atas, papan dua kolom, tabel rombongan. <1024 px: navigasi bawah 6 tombol 56 px, rombongan jadi kartu. Target sentuh minimal 44 px.

## 9. Panduan singkat
accent #0F6B70 · ink #1C2A33 · canvas #EDF1EE · surface #F7F9F7
fonts: Archivo Narrow / Archivo / IBM Plex Mono
radius 6 / 10 / 14 · tombol 48 px · status = bar warna + label resmi
