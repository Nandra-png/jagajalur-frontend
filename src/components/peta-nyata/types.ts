import type { LonLat } from './geo';

/** Data untuk PetaNyata. Dibangun dari GET /api/papan/[gateId]. Koordinat WGS84 [lon, lat]. */
export type PetaNyataData = {
  key: string;                 // id gerbang
  title: string;               // "G. Semeru · Ranu Pane"
  subtitle: string;            // "Dibuka sampai Ranu Kumbolo (km 7,77) · 15,62 km jalur"
  aria: string;                // satu kalimat ringkasan untuk pembaca layar
  route: LonLat[];             // garis jalur gerbang → puncak, berurutan
  summit: LonLat;
  pois: { id: string; name: string; at: LonLat; km: number; kind: 'gate' | 'camp' | 'top' }[];
  zone: {
    radiusKm: number | null;   // null = rekomendasi tanpa jarak
    sector: { fromDeg: number; toDeg: number; km: number } | null; // mis. tenggara 112.5–157.5°, 13 km
    cutKm: number | null;      // km awal jalur di dalam zona, DARI SERVER (jt_trail_check)
  };
  open: { km: number | null; type: 'buka_penuh' | 'buka_sampai' | 'tutup' | null };
};
