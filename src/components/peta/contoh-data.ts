import type { PetaData } from './peta-engine';

/** Data uji (sama dengan prototipe). Di aplikasi, bangun dari GET /api/papan/[gateId] lewat keGeometri() di bawah. */
export const SEMERU_UJI: PetaData = {
  key: 'SMR',
  title: 'G. Semeru · Ranupani',
  subtitle: 'Dibuka sampai Ranu Kumbolo (km 6,59) · 13,01 km jalur',
  aria: 'Peta jalur uji Semeru dari Gerbang ke Puncak. Zona radius 5 km dari puncak memotong jalur mulai km 8,03.',
  totalKm: 13.01,
  trail: [[344, 50], [294, 172], [300, 300]],
  summit: { x: 300, y: 300 },
  pois: [
    { id: 'g', name: 'Gerbang', km: 0, x: 344, y: 50 },
    { id: 'rk', name: 'Ranu Kumbolo', km: 6.59, x: 294, y: 172 },
    { id: 'pk', name: 'Puncak', km: 13.01, x: 300, y: 300 },
  ],
  zone: { circles: [100], sector: true, cutKm: 8.03 },
  open: { km: 6.59, type: 'buka_sampai' },
};

/** Ubah koordinat lon/lat (WGS84) ke unit dunia: 1 unit = 50 m, titik acuan = puncak di (300, 300). */
export function keUnit(lon: number, lat: number, ref: { lon: number; lat: number }): [number, number] {
  const mPerDegLat = 111_320, mPerDegLon = 111_320 * Math.cos((ref.lat * Math.PI) / 180);
  const east = (lon - ref.lon) * mPerDegLon, north = (lat - ref.lat) * mPerDegLat;
  return [300 + east / 50, 300 - north / 50];
}
