/** Hitungan geografi kecil untuk peta nyata (tanpa pustaka tambahan). Koordinat [lon, lat]. */
export type LonLat = [number, number];
const R = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;

export function jarakKm(a: LonLat, b: LonLat): number {
  const dLa = rad(b[1] - a[1]), dLo = rad(b[0] - a[0]);
  const s = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
export function arah(a: LonLat, b: LonLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
export function titikTujuan(p: LonLat, km: number, deg: number): LonLat {
  const d = km / R, t = rad(deg), la = rad(p[1]), lo = rad(p[0]);
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(t));
  const lo2 = lo + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return [(lo2 * 180) / Math.PI, (la2 * 180) / Math.PI];
}
/** Jalur dengan km kumulatif, potong per km, dan cari km terdekat. */
export function jalurKm(route: LonLat[]) {
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + jarakKm(route[i - 1], route[i]));
  const total = cum[cum.length - 1];
  const at = (km: number): LonLat => {
    km = Math.max(0, Math.min(total, km)); let i = 1;
    while (i < cum.length - 1 && cum[i] < km) i++;
    const u = (km - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    return [route[i - 1][0] + (route[i][0] - route[i - 1][0]) * u, route[i - 1][1] + (route[i][1] - route[i - 1][1]) * u];
  };
  const slice = (k0: number, k1: number): LonLat[] => {
    const out: LonLat[] = [at(k0)];
    for (let i = 0; i < route.length; i++) if (cum[i] > k0 && cum[i] < k1) out.push(route[i]);
    out.push(at(k1)); return out;
  };
  const kmTerdekat = (p: LonLat) => { let bi = 0, bd = Infinity; route.forEach((q, i) => { const d = jarakKm(p, q); if (d < bd) { bd = d; bi = i; } }); return cum[bi]; };
  return { cum, total, at, slice, kmTerdekat };
}
export const kmTeks = (n: number) => n.toFixed(2).replace('.', ',');
