import { jarakKm, type LonLat } from "@/components/peta-nyata/geo";
import { formatKm } from "./format";

export const MAX_GPX_BYTES = 1_048_576; // 1 MB
export const MIN_GPX_POINTS = 2;
export const MAX_GPX_POINTS = 5_000;
export const MAX_SUMMIT_DISTANCE_KM = 30;

const INDONESIA_BOUNDS = {
  minLat: -11.5,
  maxLat: 6.5,
  minLon: 94,
  maxLon: 141.5,
};

export interface GpxNamedPoi {
  id: string;
  name: string;
  km: number;
  coords: LonLat;
}

export interface GpxCheckSuccess {
  ok: true;
  points: LonLat[];
  totalKm: number;
  namedPois: GpxNamedPoi[];
  sourceKind: "trk" | "trkpt" | "rte";
  duplicateNames: string[];
  hasWaypoints: boolean;
}

export interface GpxCheckFailure {
  ok: false;
  reason: string;
  serverDetail: string;
}

export type GpxCheckResult = GpxCheckSuccess | GpxCheckFailure;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function parseLatLonAttrs(attrText: string): LonLat | null {
  const latMatch = /\blat\s*=\s*["']([^"']+)["']/i.exec(attrText);
  const lonMatch = /\blon\s*=\s*["']([^"']+)["']/i.exec(attrText);
  if (!latMatch || !lonMatch) return null;
  const lat = Number(latMatch[1]);
  const lon = Number(lonMatch[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return [lon, lat];
}

function extractPointsByTag(xml: string, tagName: string): LonLat[] {
  const re = new RegExp(`<(?:[\\w-]+:)?${tagName}\\b([^>]*)>`, "gi");
  const pts: LonLat[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    const pt = parseLatLonAttrs(match[1]);
    if (pt) pts.push(pt);
  }
  return pts;
}

function extractTrkSegPoints(xml: string): LonLat[] {
  const trkSegRe = /<(?:[\w-]+:)?trkseg\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?trkseg>/gi;
  const pts: LonLat[] = [];
  let segMatch: RegExpExecArray | null;
  while ((segMatch = trkSegRe.exec(xml)) !== null) {
    pts.push(...extractPointsByTag(segMatch[1], "trkpt"));
  }
  return pts;
}

function extractRtePoints(xml: string): LonLat[] {
  const rteRe = /<(?:[\w-]+:)?rte\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?rte>/gi;
  const pts: LonLat[] = [];
  let rteMatch: RegExpExecArray | null;
  while ((rteMatch = rteRe.exec(xml)) !== null) {
    pts.push(...extractPointsByTag(rteMatch[1], "rtept"));
  }
  return pts;
}

function extractWaypoints(xml: string): Array<{ name: string; coords: LonLat }> {
  const wptRe =
    /<(?:[\w-]+:)?wpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?wpt>)/gi;
  const out: Array<{ name: string; coords: LonLat }> = [];
  let match: RegExpExecArray | null;
  while ((match = wptRe.exec(xml)) !== null) {
    const coords = parseLatLonAttrs(match[1]);
    const inner = match[2] ?? "";
    if (!coords || !inner) continue;
    const nameMatch =
      /<(?:[\w-]+:)?name\b[^>]*>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/(?:[\w-]+:)?name>/i.exec(
        inner
      );
    if (!nameMatch) continue;
    const rawName = nameMatch[1] ?? nameMatch[2] ?? "";
    const name = decodeXmlEntities(rawName);
    if (name) {
      out.push({ name, coords });
    }
  }
  return out;
}

export function parseAndCheckGpx(
  xmlText: string,
  summit: LonLat | null,
  byteLength?: number
): GpxCheckResult {
  const size =
    byteLength ??
    (typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(xmlText).byteLength
      : xmlText.length);

  if (size > MAX_GPX_BYTES) {
    return {
      ok: false,
      reason: "Ukuran berkas melebihi batas 1 MB.",
      serverDetail: "GPX file exceeds 1 MB limit.",
    };
  }

  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(xmlText)) {
    return {
      ok: false,
      reason: "Berkas ditolak karena mengandung DOCTYPE/ENTITY.",
      serverDetail: "GPX rejected: DOCTYPE/ENTITY is not allowed.",
    };
  }

  if (!/<(?:[\w-]+:)?gpx\b/i.test(xmlText)) {
    return {
      ok: false,
      reason: "Berkas tidak memiliki elemen akar <gpx> yang valid.",
      serverDetail: "Invalid GPX: no <gpx> root element found.",
    };
  }

  let sourceKind: "trk" | "trkpt" | "rte" = "trk";
  let points = extractTrkSegPoints(xmlText);
  if (points.length === 0) {
    sourceKind = "trkpt";
    points = extractPointsByTag(xmlText, "trkpt");
  }
  if (points.length === 0) {
    sourceKind = "rte";
    points = extractRtePoints(xmlText);
  }

  if (points.length < MIN_GPX_POINTS) {
    return {
      ok: false,
      reason: "Jalur harus memiliki minimal 2 titik jejak.",
      serverDetail: "GPX trail must contain at least 2 track points.",
    };
  }

  if (points.length > MAX_GPX_POINTS) {
    return {
      ok: false,
      reason: `Jumlah titik jejak (${points.length.toLocaleString("id-ID")}) melebihi batas 5.000 titik.`,
      serverDetail: `GPX trail has too many points (${points.length}); maximum is 5000.`,
    };
  }

  for (let i = 0; i < points.length; i++) {
    const [lon, lat] = points[i];
    if (
      lat < INDONESIA_BOUNDS.minLat ||
      lat > INDONESIA_BOUNDS.maxLat ||
      lon < INDONESIA_BOUNDS.minLon ||
      lon > INDONESIA_BOUNDS.maxLon
    ) {
      return {
        ok: false,
        reason: `Ada titik jalur di luar wilayah Indonesia (titik ke-${i + 1}).`,
        serverDetail: `Track point ${i + 1} is outside Indonesia bounds.`,
      };
    }

    if (summit) {
      const distKm = jarakKm([lon, lat], summit);
      if (distKm > MAX_SUMMIT_DISTANCE_KM) {
        return {
          ok: false,
          reason: `Ada titik jalur yang berjarak ${formatKm(distKm)} km dari puncak (batas maksimal 30 km).`,
          serverDetail: `Track point ${i + 1} is ${distKm.toFixed(1)} km from the volcano summit (max 30 km).`,
        };
      }
    }
  }

  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + jarakKm(points[i - 1], points[i]));
  }
  const totalKm = cum[cum.length - 1];

  const rawWpts = extractWaypoints(xmlText);
  const seenNames = new Set<string>();
  const duplicateNames: string[] = [];
  const namedPois: GpxNamedPoi[] = [];

  for (let i = 0; i < rawWpts.length; i++) {
    const w = rawWpts[i];
    const key = w.name.toLowerCase();
    if (seenNames.has(key)) {
      if (!duplicateNames.includes(w.name)) {
        duplicateNames.push(w.name);
      }
      continue;
    }
    seenNames.add(key);

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let j = 0; j < points.length; j++) {
      const d = jarakKm(w.coords, points[j]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = j;
      }
    }

    namedPois.push({
      id: `wpt-${namedPois.length + 1}`,
      name: w.name,
      km: Number(cum[bestIdx].toFixed(2)),
      coords: points[bestIdx],
    });
  }

  namedPois.sort((a, b) => a.km - b.km);

  return {
    ok: true,
    points,
    totalKm,
    namedPois,
    sourceKind,
    duplicateNames,
    hasWaypoints: rawWpts.length > 0,
  };
}

export function translateServerGpxError(
  status: number,
  detail?: string
): string {
  if (status === 401) return "Sesi habis, masuk lagi.";
  if (status === 403)
    return "Hanya akun pengelola yang bisa mengganti garis jalur.";
  if (status === 404) return "Gerbang bukan milik organisasi Anda.";
  if (status === 413) return "Berkas lebih dari 1 MB.";
  if (status === 415) return "Format kiriman salah.";

  const msg = (detail ?? "").toLowerCase();
  if (msg.includes("outside indonesia")) {
    return "Ada titik jalur di luar wilayah Indonesia.";
  }
  if (msg.includes("km from the volcano")) {
    return "Ada titik jalur yang berjarak lebih dari 30 km dari puncak gunung.";
  }
  if (msg.includes("too many")) {
    return "Jumlah titik jejak melebihi batas maksimal 5.000 titik.";
  }
  if (msg.includes("at least")) {
    return "Jalur harus memiliki minimal 2 titik jejak.";
  }
  if (msg.includes("doctype") || msg.includes("entity")) {
    return "Berkas ditolak karena mengandung DOCTYPE/ENTITY.";
  }
  if (msg.includes("no <gpx>")) {
    return "Berkas tidak memiliki elemen akar <gpx> yang valid.";
  }
  return detail || "Berkas GPX gagal diperiksa oleh server.";
}
