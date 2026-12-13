import jalur from './jalur-semeru-osm.json';
import { jalurKm, kmTeks, jarakKm, type LonLat } from './geo';
import type { PetaNyataData } from './types';

/**
 * CONTOH data Semeru untuk uji tampilan (sama dengan patokan-peta-nyata.html).
 * Zona 5 km dan keputusan "buka sampai Ranu Kumbolo" adalah data contoh, bukan rekomendasi PVMBG.
 * Di aplikasi, route/pois dari tabel jalur gerbang, zone.cutKm dari jt_trail_check, open dari keputusan.
 */
export function contohSemeru(): PetaNyataData {
  const route = (jalur.features[0].geometry.coordinates as LonLat[]);
  const summit: LonLat = [112.92248, -8.1078426];
  const J = jalurKm(route);
  const km = (p: LonLat) => J.kmTerdekat(p);
  const rk: LonLat = [112.9194761, -8.0462986];
  let cut: number | null = null; for (let i = 0; i < route.length; i++) if (jarakKm(route[i], summit) <= 5) { cut = J.cum[i]; break; }
  const open = km(rk);
  return {
    key: 'SMR', title: 'G. Semeru · Ranu Pane', subtitle: `Dibuka sampai Ranu Kumbolo (km ${kmTeks(open)}) · ${kmTeks(J.total)} km jalur`,
    aria: `Peta 3D jalur Ranu Pane ke Puncak Mahameru. Zona contoh radius 5 km memotong jalur mulai km ${kmTeks(cut ?? 0)}.`,
    route, summit,
    pois: [
      { id: 'g', name: 'Gerbang Ranu Pane', at: route[0], km: 0, kind: 'gate' },
      { id: 'rk', name: 'Ranu Kumbolo', at: rk, km: open, kind: 'camp' },
      { id: 'km', name: 'Kalimati', at: [112.9177174, -8.0876763], km: km([112.9177174, -8.0876763]), kind: 'camp' },
      { id: 'ar', name: 'Arcopodo', at: [112.9199737, -8.0976748], km: km([112.9199737, -8.0976748]), kind: 'camp' },
      { id: 'pk', name: 'Puncak Mahameru', at: summit, km: J.total, kind: 'top' },
    ],
    zone: { radiusKm: 5, sector: { fromDeg: 112.5, toDeg: 157.5, km: 13 }, cutKm: cut },
    open: { km: open, type: 'buka_sampai' },
  };
}
