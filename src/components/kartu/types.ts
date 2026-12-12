// Data yang dibekukan ke Kartu Rombongan (dari GET /api/cards/{kode}).
// Tidak ada nama, NIK, atau nomor telepon di sini.
export type LevelNum = 1 | 2 | 3 | 4;

export type KartuData = {
  code: string;                 // kode kartu 10 karakter, mis. "K7Q2MX9RTA"
  gateName: string;             // "Gerbang uji Ranupani"
  volcano: string;              // "G. Semeru"
  level: LevelNum;              // 3
  levelLabel: string;           // label resmi apa adanya: "Level III (Siaga)"
  decisionType: 'buka_penuh' | 'buka_sampai' | 'tutup';
  decisionText: string;         // "Dibuka sampai Ranu Kumbolo" (tanpa km)
  openUntilKm: number | null;   // km titik batas; null bila tutup
  trailKm: number;              // panjang jalur, mis. 13.01
  zone: { fromKm: number; toKm: number } | null; // null = rekomendasi tanpa jarak
  pois: { name: string; km: number }[];          // titik penting termasuk gerbang (0) dan puncak
  tripCode: string;             // kode booking, mis. "UJI-001"
  groupSize: number;            // jumlah orang
  dataAt: string;               // ISO 8601: waktu data YANG DIBEKUKAN saat kartu dibuat
  emergencyContact: string | null; // kontak darurat gerbang dari pengelola
  varNo: string;                // nomor laporan VAR
  recoText: string;             // teks rekomendasi resmi, utuh, tidak diringkas
  contentHash: string;          // SHA-256 isi kartu (hex)
};
