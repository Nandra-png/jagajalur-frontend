import type { GeoFeatureCollection, LngLat, TrailPoi } from "./types";

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function destinationPoint(
  origin: LngLat,
  distanceKm: number,
  bearingDeg: number
): LngLat {
  const [lng, lat] = origin;
  const angDist = distanceKm / EARTH_RADIUS_KM;
  const brng = toRad(bearingDeg);
  const lat1 = toRad(lat);
  const lng1 = toRad(lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angDist) +
      Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1),
      Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return [Number(toDeg(lng2).toFixed(6)), Number(toDeg(lat2).toFixed(6))];
}

export function buildCircleRing(
  center: LngLat,
  radiusKm: number,
  steps = 64
): LngLat[] {
  const ring: LngLat[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const bearing = (i / steps) * 360;
    ring.push(destinationPoint(center, radiusKm, bearing));
  }
  return ring;
}

export function buildSectorRing(
  center: LngLat,
  radiusKm: number,
  bearingDeg: number,
  spreadDeg = 45,
  arcSteps = 24
): LngLat[] {
  const half = spreadDeg / 2;
  const start = bearingDeg - half;
  const end = bearingDeg + half;
  const ring: LngLat[] = [center];
  for (let i = 0; i <= arcSteps; i += 1) {
    const angle = start + (i / arcSteps) * (end - start);
    ring.push(destinationPoint(center, radiusKm, angle));
  }
  ring.push(center);
  return ring;
}

export function interpolateTrailAtKm(pois: TrailPoi[], targetKm: number): LngLat {
  if (pois.length === 0) return [0, 0];
  if (targetKm <= pois[0].km) return pois[0].coords;
  const last = pois[pois.length - 1];
  if (targetKm >= last.km) return last.coords;

  for (let i = 0; i < pois.length - 1; i += 1) {
    const a = pois[i];
    const b = pois[i + 1];
    if (targetKm >= a.km && targetKm <= b.km) {
      const span = b.km - a.km || 1;
      const t = (targetKm - a.km) / span;
      return [
        Number((a.coords[0] + (b.coords[0] - a.coords[0]) * t).toFixed(6)),
        Number((a.coords[1] + (b.coords[1] - a.coords[1]) * t).toFixed(6)),
      ];
    }
  }
  return last.coords;
}

export function buildTrailCutCoords(
  pois: TrailPoi[],
  cutKm: [number, number]
): LngLat[] {
  const [startKm, endKm] = cutKm;
  if (pois.length < 2 || endKm <= startKm) return [];

  const coords: LngLat[] = [interpolateTrailAtKm(pois, startKm)];
  for (const poi of pois) {
    if (poi.km > startKm && poi.km < endKm) {
      coords.push(poi.coords);
    }
  }
  coords.push(interpolateTrailAtKm(pois, endKm));
  return coords;
}

export function buildContourFeatures(
  summit: LngLat,
  maxRadiusKm: number
): GeoFeatureCollection {
  const fractions = [0.22, 0.48, 0.78, 1.12];
  return {
    type: "FeatureCollection",
    features: fractions.map((f, idx) => ({
      type: "Feature",
      properties: { ring: idx + 1 },
      geometry: {
        type: "LineString",
        coordinates: buildCircleRing(summit, maxRadiusKm * f, 72),
      },
    })),
  };
}
