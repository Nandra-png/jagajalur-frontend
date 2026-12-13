/**
 * Mapping from the API's wire shape to the shapes the board screen renders.
 *
 * The API speaks the language of the database: snake_case, ids as numbers,
 * GeoJSON from PostGIS, timestamps as ISO strings. The screens speak the
 * language of the design: camelCase, ids as strings, coordinates as arrays.
 * Everything here is a pure function of the API payload, so it is testable
 * without a database or a browser.
 */
import type { KartuData } from "@/components/kartu/types";
import type { PetaNyataData } from "@/components/peta-nyata/types";
import {
  computeStrip,
  formatDecisionText,
  formatKm,
  formatTrailSummarySentence,
  OFFICIAL_LEVEL_LABELS,
} from "../format";
import type {
  DecisionType,
  EmergencyAlert,
  GateBoardResponse,
  GateDecision,
  GateSummary,
  LngLat,
  TrailPoi,
  TripCardPayload,
  TripRecord,
  TripStatus,
  VolcanoLevel,
  ZoneRecommendation,
} from "../types";

/* ------------------------------------------------------------------ wire types
 * Field names follow the API exactly (see docs/handoff-frontend.md). Do not
 * rename them here: a rename would hide a contract drift instead of showing it.
 */

export interface WireGate {
  id: number;
  name: string;
  short_name?: string | null;
  volcano_code: string;
  level: number;
  level_label: string;
  is_stale: boolean;
  stale_after: string | null;
  data_fetched_at: string | null;
  emergency_contact?: string | null;
  gate_point?: [number, number] | null;
  volcano?: {
    name?: string | null;
    province?: string | null;
    regency?: string | null;
    elevation_m?: number | null;
    point?: [number, number] | null;
  } | null;
}

export interface WireReco {
  text: string;
  noticenumber: string;
  tanggal: string;
  punya_jarak: boolean;
}

export interface WirePoi {
  id: number;
  name: string;
  km: number;
  geojson: unknown;
}

export interface WirePotongan {
  part_id: number;
  kind: string;
  label: string;
  noticenumber: string;
  from_km: number;
  to_km: number;
  length_km: number;
  geojson: unknown;
}

export interface WireGateBoard {
  gate: WireGate;
  rekomendasi: WireReco | null;
  zona: { id: number; geojson: unknown } | null;
  jalur: {
    id: number;
    name: string;
    length_km: number;
    geojson: unknown;
    poi: WirePoi[];
  } | null;
  potongan: WirePotongan[];
  keputusan: {
    id: number;
    decision: DecisionType;
    zone_id: number | null;
    level_seen: number | null;
    open_until_poi_id: number | null;
    checked_at: string;
  } | null;
  perlu_diperiksa: boolean;
  jalur_berubah?: boolean;
  rombongan_aktif: Array<{
    id: number;
    booking_ref: string | null;
    group_size: number;
    status: string;
    bisa_sms: boolean;
  }>;
  alert_belum_konfirmasi: Array<{
    id: number;
    severity: string;
    created_at: string;
    simulated: boolean;
    ack_code?: string | null;
  }>;
  data_time: Array<{ route: string; last_ok_at: string | null }>;
  atribusi: string;
}

export interface WireGateSummary {
  id: number;
  name: string;
  short_name?: string | null;
  volcano_code: string;
  volcano_name: string;
  province: string | null;
  regency?: string | null;
  elevation_m?: number | null;
  emergency_contact?: string | null;
  level: number;
  level_label: string;
  is_stale: boolean;
  needs_check: boolean;
  active_trip_count: number;
  has_trail: boolean;
}

/** Card content as stored in trip_card.content by the API. */
export interface WireCardContent {
  gerbang?: string;
  gerbang_singkat?: string | null;
  gunung?: string;
  gunung_nama?: string | null;
  elevasi_m?: number | null;
  provinsi?: string | null;
  status_label?: string;
  kontak_darurat?: string | null;
  rekomendasi?: { text?: string; noticenumber?: string; tanggal?: string };
  keputusan?: DecisionType;
  buka_sampai?: string | null;
  diputuskan_pada?: string;
  rombongan?: {
    booking_ref?: string;
    jumlah?: number;
    mulai?: string;
    selesai?: string;
  };
  atribusi?: string;
}

/* --------------------------------------------------------------------- values */

const JAKARTA = "Asia/Jakarta";

/** Jakarta time as the screens print it: "12.58". */
export function jamWib(iso: string | null | undefined): string {
  if (!iso) return "--.--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--.--";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: JAKARTA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const hh = parts.find((p) => p.type === "hour")?.value ?? "00";
  const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hh}.${mm}`;
}

/** "10 Desember 2026" from a date-only value or an ISO timestamp. */
export function tanggalId(value: string | null | undefined): string {
  if (!value) return "-";
  const raw = String(value);
  // A bare date (what Postgres sends for a `date` column) is already a Jakarta
  // calendar day: converting it through UTC would shift it back one day.
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const d = new Date(isDateOnly ? `${raw}T00:00:00+07:00` : raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: JAKARTA,
  }).format(d);
}

const LEVEL_BY_ROMAN: Record<string, VolcanoLevel> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
};

/** "Level III (Siaga)" -> 3. Falls back to `fallback` when the label is odd. */
export function levelFromLabel(
  label: string | null | undefined,
  fallback: VolcanoLevel = 1
): VolcanoLevel {
  const roman = /Level\s+(IV|III|II|I)\b/i.exec(label ?? "")?.[1];
  if (roman) return LEVEL_BY_ROMAN[roman.toUpperCase()] ?? fallback;
  return fallback;
}

function levelOf(value: number | null | undefined): VolcanoLevel {
  const n = Math.round(Number(value ?? 1));
  return (n >= 1 && n <= 4 ? n : 1) as VolcanoLevel;
}

/* ------------------------------------------------------------------- geometry */

interface GeoLike {
  type: string;
  coordinates: unknown;
}

function asGeoJson(value: unknown): GeoLike | null {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as GeoLike;
      return typeof parsed?.type === "string" ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof value === "object" && "type" in (value as object)) {
    return value as GeoLike;
  }
  return null;
}

/** A Point is [lon, lat]; so is LngLat. */
function pointOf(value: unknown): LngLat | null {
  const geo = asGeoJson(value);
  if (!geo || geo.type !== "Point") return null;
  const c = geo.coordinates as unknown;
  if (!Array.isArray(c) || c.length < 2) return null;
  return [Number(c[0]), Number(c[1])];
}

function lineOf(value: unknown): LngLat[] {
  const geo = asGeoJson(value);
  if (!geo || geo.type !== "LineString") return [];
  const coords = geo.coordinates as unknown;
  if (!Array.isArray(coords)) return [];
  return (coords as LngLat[]).filter((c) => Array.isArray(c) && c.length >= 2);
}

/* -------------------------------------------------------------- recommendation */

/**
 * The API sends the recommendation as one verbatim blob. The board renders one
 * line per numbered point, so split on the numbering and change nothing else.
 */
export function splitRecommendation(text: string): string[] {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return [];
  const parts = trimmed.split(/\n?\s*(?=\d+\.\s)/).map((s) => s.trim());
  const lines = parts.filter(Boolean);
  return lines.length > 0 ? lines : [trimmed];
}

/** Kilometres stated inside a part label, e.g. "radius 5 km" or "sektor 13 km". */
function kmFromLabel(label: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*km/i.exec(label ?? "");
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function adaptZone(
  wire: WireGateBoard,
  isSimulated = false
): ZoneRecommendation {
  const reco = wire.rekomendasi;
  const potongan = wire.potongan ?? [];
  const radiusPart = potongan.find((p) => p.kind === "radius") ?? null;
  const sectorPart = potongan.find((p) => p.kind === "sector") ?? null;
  const cut = radiusPart ?? potongan[0] ?? null;

  return {
    id: wire.zona ? String(wire.zona.id) : "",
    varNumber: reco?.noticenumber ?? "-",
    dateLabel: tanggalId(reco?.tanggal),
    lines: reco ? splitRecommendation(reco.text) : [],
    punya_jarak: Boolean(reco?.punya_jarak),
    label: cut?.label ?? (reco?.punya_jarak ? "jarak tidak terbaca" : "tanpa jarak"),
    radiusKm: radiusPart ? kmFromLabel(radiusPart.label) : null,
    sectorKm: sectorPart ? kmFromLabel(sectorPart.label) : null,
    // The API sends the sector as a polygon. The map draws that polygon, so the
    // bearing fields stay null rather than being guessed from the geometry.
    sectorBearingDeg: null,
    sectorSpreadDeg: null,
    cutKm: cut ? [Number(cut.from_km), Number(cut.to_km)] : null,
    isSimulated,
  };
}

/* ------------------------------------------------------------------ board bits */

export function adaptPois(wire: WireGateBoard): TrailPoi[] {
  if (!wire.jalur) return [];
  const out: TrailPoi[] = [];
  for (const p of wire.jalur.poi ?? []) {
    const coords = pointOf(p.geojson);
    if (!coords) continue;
    out.push({ id: String(p.id), name: p.name, km: Number(p.km), coords });
  }
  return out;
}

const TRIP_STATUSES: readonly TripStatus[] = ["terdaftar", "naik", "turun", "batal"];

function asTripStatus(value: string): TripStatus {
  return (TRIP_STATUSES as readonly string[]).includes(value)
    ? (value as TripStatus)
    : "terdaftar";
}

export function adaptTrips(wire: WireGateBoard): TripRecord[] {
  return (wire.rombongan_aktif ?? []).map((t) => ({
    id: String(t.id),
    gateId: String(wire.gate.id),
    bookingCode: t.booking_ref ?? "-",
    size: Number(t.group_size),
    // The board endpoint does not carry trip dates; the row renders without them.
    startDate: "",
    endDate: "",
    status: asTripStatus(t.status),
    bisa_sms: Boolean(t.bisa_sms),
    cardCode: "",
    createdAt: "",
  }));
}

export function adaptDecision(
  wire: WireGateBoard,
  pois: TrailPoi[]
): GateDecision | null {
  const d = wire.keputusan;
  if (!d) return null;
  const poi =
    d.open_until_poi_id === null
      ? null
      : (pois.find((p) => p.id === String(d.open_until_poi_id)) ?? null);

  return {
    id: String(d.id),
    gateId: String(wire.gate.id),
    zoneId: d.zone_id === null ? "" : String(d.zone_id),
    levelSeen: levelOf(d.level_seen ?? wire.gate.level),
    decision: d.decision,
    openUntilPoiId: poi?.id ?? null,
    openUntilPoiName: poi?.name ?? null,
    openUntilKm: poi?.km ?? null,
    note: "",
    checkedAt: jamWib(d.checked_at),
    checkedAtIso: d.checked_at,
  };
}

/**
 * The API only says whether the board needs a look; this turns that boolean into
 * the sentence the banner shows, using the same wording as the demo store.
 */
export function needReason(
  wire: WireGateBoard,
  decision: GateDecision | null
): string {
  if (!wire.perlu_diperiksa) return "";
  if (!decision) return "Belum ada keputusan hari ini.";
  const zoneId = wire.zona ? String(wire.zona.id) : "";
  if (zoneId && decision.zoneId !== zoneId) {
    return `Rekomendasi berubah sejak keputusan ${decision.checkedAt}.`;
  }
  if (decision.levelSeen !== levelOf(wire.gate.level)) {
    return `Status berubah sejak keputusan ${decision.checkedAt}.`;
  }
  return "Keputusan terakhir sudah tidak berlaku untuk hari ini.";
}

export function adaptPeta(
  wire: WireGateBoard,
  zone: ZoneRecommendation,
  decision: GateDecision | null
): PetaNyataData | null {
  if (!wire.jalur) return null;
  const route = lineOf(wire.jalur.geojson);
  if (route.length < 2) return null;

  const pois = adaptPois(wire);
  const totalKm = Number(wire.jalur.length_km);
  const summit = pois.find((p) => p.km >= totalKm - 0.05);
  if (!summit) return null;

  const decisionText = decision
    ? formatDecisionText(decision, pois)
    : "Belum ada keputusan hari ini";
  const subtitle = `${decisionText} · ${formatKm(totalKm)} km jalur`;

  return {
    key: String(wire.gate.id),
    title: `${wire.gate.name}`,
    subtitle,
    aria: `${wire.gate.name}. ${wire.gate.level_label}. ${subtitle}.`,
    route,
    summit: summit.coords,
    pois: pois.map((p) => ({
      id: p.id,
      name: p.name,
      at: p.coords,
      km: p.km,
      kind: p.km <= 0.001 ? "gate" : p.id === summit.id ? "top" : "camp",
    })),
    zone: {
      radiusKm: zone.radiusKm,
      sector: zone.sectorKm ? { fromDeg: 0, toDeg: 0, km: zone.sectorKm } : null,
      cutKm: zone.cutKm ? zone.cutKm[0] : null,
    },
    open: wire.jalur_berubah
      ? { km: null, type: null }
      : { km: decision?.openUntilKm ?? null, type: decision?.decision ?? null },
  };
}

/** Full board payload, ready for GateBoardClient. */
/**
 * The board carries the alerts still waiting for a confirmation. Without this the
 * emergency banner never appeared on a backend-powered board, even though the API
 * reported one: the screen was told there was nothing to confirm.
 */
export function adaptActiveAlert(wire: WireGateBoard): EmergencyAlert | null {
  const first = wire.alert_belum_konfirmasi?.[0];
  if (!first) return null;
  const severity = String(first.severity ?? "");
  const headline = severity === "darurat" ? "Pesan darurat gerbang" : "Pesan gerbang";
  const sentIso = first.created_at ?? "";
  return {
    id: String(first.id),
    code: first.ack_code ?? "",
    gateId: String(wire.gate.id),
    volcanoShort: wire.gate.volcano_code ?? "",
    headline: first.simulated ? `${headline} (simulasi)` : headline,
    detail: `${wire.gate.name} mengirim pesan yang belum dikonfirmasi.`,
    shortSummary: `Belum dikonfirmasi sejak ${jamWib(sentIso)} WIB.`,
    isSimulated: Boolean(first.simulated),
    sentAtWib: jamWib(sentIso),
    sentAtIso: sentIso,
    acked: false,
    ackedAtWib: null,
    ackMinutes: null,
    smsText: "",
    smsChars: 0,
    smsSegments: 0,
    targets: [],
  };
}

export function adaptBoard(
  wire: WireGateBoard,
  options: { gates?: GateSummary[] } = {}
): GateBoardResponse {
  const pois = adaptPois(wire);
  const zone = adaptZone(wire);
  const decision = adaptDecision(wire, pois);
  const totalKm = wire.jalur ? Number(wire.jalur.length_km) : 0;
  const hasTrail = Boolean(wire.jalur) && pois.length >= 2;
  const level = levelOf(wire.gate.level);
  const jalurBerubah = Boolean(wire.jalur_berubah);
  const reason =
    jalurBerubah && decision
      ? `Garis jalur diganti sejak keputusan ${decision.checkedAt}.`
      : needReason(wire, decision);

  const strip = computeStrip(totalKm, pois, decision, zone, hasTrail, jalurBerubah);

  const poiInZoneIds =
    hasTrail && zone.cutKm
      ? pois.filter((p) => p.km >= zone.cutKm![0] - 0.001).map((p) => p.id)
      : [];

  const summarySentence = formatTrailSummarySentence({
    hasTrail,
    zoneLabel: zone.label,
    hasZoneCut: Boolean(zone.cutKm),
    pois,
    totalKm,
    poiInZoneIds,
  });

  const cutRangeLabel =
    hasTrail && zone.cutKm
      ? `km ${formatKm(zone.cutKm[0])}–${formatKm(zone.cutKm[1])}`
      : null;

  const empty = { type: "FeatureCollection" as const, features: [] };
  const geojson = {
    zones: wire.zona?.geojson
      ? {
          type: "FeatureCollection" as const,
          features: [
            {
              type: "Feature" as const,
              properties: { kind: "zone" },
              geometry: wire.zona.geojson as never,
            },
          ],
        }
      : empty,
    trail: wire.jalur?.geojson
      ? {
          type: "FeatureCollection" as const,
          features: [
            {
              type: "Feature" as const,
              properties: { gateId: String(wire.gate.id) },
              geometry: wire.jalur.geojson as never,
            },
          ],
        }
      : empty,
    cut: {
      type: "FeatureCollection" as const,
      features: (wire.potongan ?? [])
        .filter((p) => Boolean(p.geojson))
        .map((p) => ({
          type: "Feature" as const,
          properties: { kind: p.kind, label: p.label },
          geometry: p.geojson as never,
        })),
    },
    // The API has no contour source; the map draws its own terrain.
    contours: empty,
  };

  return {
    gates: options.gates ?? [],
    gate: {
      id: String(wire.gate.id),
      shortName: wire.gate.short_name ?? wire.gate.name,
      volcanoName: wire.gate.volcano?.name ?? wire.gate.volcano_code,
      gateName: wire.gate.name,
      gateShort: wire.gate.short_name ?? wire.gate.name,
      province: wire.gate.volcano?.province ?? "",
      emergencyContact: wire.gate.emergency_contact ?? "",
      level,
      levelLabel: wire.gate.level_label || OFFICIAL_LEVEL_LABELS[level],
      levelSimulated: false,
      hasTrail,
      trailId: wire.jalur ? String(wire.jalur.id) : `trail-${wire.gate.id}-0`,
      trailFileName: wire.jalur?.name ?? null,
      isSample: false,
      totalKm,
      // Prefer the volcano's own point: the trail's last vertex is the end of the
      // drawn line, which is not always the summit the zone is measured from.
      summit:
        wire.gate.volcano?.point ??
        (pois.length > 0 ? pois[pois.length - 1].coords : null),
      trailCoords: pois.map((p) => p.coords),
      pois,
    },
    rekomendasi: zone,
    decision,
    decisionText: decision
      ? formatDecisionText(decision, pois)
      : "Belum ada keputusan hari ini",
    perlu_diperiksa: Boolean(wire.perlu_diperiksa) || jalurBerubah,
    jalur_berubah: jalurBerubah,
    needReason: reason,
    strip,
    trailCheck: {
      hasTrail,
      hasZoneDistance: hasTrail && zone.punya_jarak && Boolean(zone.cutKm),
      cutRangeLabel,
      summarySentence,
      poiInZoneIds,
    },
    geojson,
    peta: adaptPeta(wire, zone, decision),
    trips: adaptTrips(wire),
    activeAlert: adaptActiveAlert(wire),
    dataTimeWib: jamWib(wire.gate.data_fetched_at),
    is_stale: Boolean(wire.gate.is_stale),
    staleSinceWib: wire.gate.is_stale
      ? jamWib(wire.gate.data_fetched_at)
      : null,
    // Anything the API serves came from ingested MAGMA snapshots.
    dataSource: "magma",
  };
}

export function adaptGateSummaries(rows: WireGateSummary[]): GateSummary[] {
  return rows.map((g) => {
    const level = levelOf(g.level);
    return {
      id: String(g.id),
      shortName: g.short_name ?? g.volcano_name,
      volcanoName: g.volcano_name,
      gateName: g.name,
      gateShort: g.short_name ?? g.name,
      province: g.province ?? "",
      level,
      levelLabel: g.level_label || OFFICIAL_LEVEL_LABELS[level],
      perlu_diperiksa: Boolean(g.needs_check),
      needs_check: Boolean(g.needs_check),
      activeTripCount: Number(g.active_trip_count),
      hasTrail: Boolean(g.has_trail),
      isSample: false,
      isStale: Boolean(g.is_stale),
    } satisfies GateSummary;
  });
}

/**
 * Card payload from the frozen JSON the API stored at issue time.
 *
 * The board-derived fields (trail length, cut range, strip) are deliberately
 * empty: the card is a frozen record, and the API does not store the trail with
 * it. Rendering a cut the card never contained would be a lie about the paper.
 */
export function adaptCard(
  code: string,
  content: WireCardContent,
  contentHash: string,
  decisionAtIso: string
): TripCardPayload | null {
  const reco = content?.rekomendasi;
  if (!reco) return null;

  const label = content.status_label ?? "";
  const level = levelFromLabel(label, 1);
  const lines = splitRecommendation(reco.text ?? "");
  const decisionType: DecisionType = content.keputusan ?? "tutup";

  return {
    code,
    gateId: "",
    gateName: content.gerbang_singkat ?? content.gerbang ?? "",
    volcanoName: content.gunung_nama ?? content.gunung ?? "",
    bookingCode: content.rombongan?.booking_ref ?? "",
    size: Number(content.rombongan?.jumlah ?? 0),
    startDate: content.rombongan?.mulai ?? "",
    endDate: content.rombongan?.selesai ?? "",
    decisionId: "",
    decisionType,
    decisionText:
      decisionType === "buka_sampai"
        ? `Dibuka sampai ${content.buka_sampai ?? "titik batas"}`
        : decisionType === "buka_penuh"
          ? "Dibuka penuh"
          : "Ditutup",
    level,
    levelLabel: label || OFFICIAL_LEVEL_LABELS[level],
    varNumber: reco.noticenumber ?? "-",
    recommendationLines: lines,
    isSimulated: false,
    emergencyContact: content.kontak_darurat ?? "",
    dataTimeWib: jamWib(decisionAtIso),
    createdAtWib: jamWib(decisionAtIso),
    contentHash,
    strip: computeStrip(
      0,
      [],
      null,
      {
        id: "",
        varNumber: reco.noticenumber ?? "-",
        dateLabel: tanggalId(reco.tanggal),
        lines,
        punya_jarak: false,
        label: "tanpa jarak",
        radiusKm: null,
        sectorKm: null,
        sectorBearingDeg: null,
        sectorSpreadDeg: null,
        cutKm: null,
        isSimulated: false,
      },
      false
    ),
  };
}

/** Wire shape of the delivery the API returns for an ack code. */
export interface WireDelivery {
  message: string;
  status: string;
  sent_at: string | null;
  acked_at: string | null;
}

const DELIVERY_STATUS_TEXT: Record<string, string> = {
  queued: "Menunggu dikirim",
  sent: "Terkirim, belum dikonfirmasi",
  acked: "Sudah dikonfirmasi",
  failed: "Gagal dikirim",
};

/**
 * The API stores one delivery row per ack code, with no gate, gate list or SMS
 * target detail. The alert screen needs more, so the missing parts are left
 * empty and the screen omits them rather than inventing a target list.
 */
export function adaptDelivery(code: string, wire: WireDelivery): EmergencyAlert {
  const isSimulated = /^\s*SIMULASI:/i.test(wire.message ?? "");
  const statusText = DELIVERY_STATUS_TEXT[wire.status] ?? wire.status;
  const acked = wire.status === "acked" || Boolean(wire.acked_at);
  const ackMinutes =
    acked && wire.sent_at && wire.acked_at
      ? Math.max(
          0,
          Math.round(
            (new Date(wire.acked_at).getTime() - new Date(wire.sent_at).getTime()) / 60000
          )
        )
      : null;

  return {
    id: code,
    code,
    gateId: "",
    volcanoShort: "",
    headline: isSimulated ? "Pesan darurat (simulasi)" : "Pesan darurat",
    detail: wire.message ?? "",
    shortSummary: (wire.message ?? "").slice(0, 140),
    isSimulated,
    sentAtWib: jamWib(wire.sent_at),
    sentAtIso: wire.sent_at ?? "",
    acked,
    ackedAtWib: acked ? jamWib(wire.acked_at) : null,
    ackMinutes,
    smsText: wire.message ?? "",
    smsChars: (wire.message ?? "").length,
    // Segment count assumes GSM-7 at 160 characters per segment, the same rule
    // the demo store uses; a longer message simply needs more segments.
    smsSegments: Math.max(1, Math.ceil((wire.message ?? "").length / 160)),
    // The API stores one row per delivery, so the only honest "target" row is the
    // delivery status itself; there is no per-contact breakdown to show.
    targets: [{ label: "Status pengiriman", statusText }],
  };
}

/** The subset the /kartu screen renders, from a full card payload. */
export function toKartuData(card: TripCardPayload, dataAtIso: string): KartuData {
  return {
    code: card.code,
    gateName: card.gateName,
    volcano: card.volcanoName,
    level: card.level,
    levelLabel: card.levelLabel,
    decisionType: card.decisionType,
    decisionText: card.decisionText,
    openUntilKm: card.strip?.openKm ?? null,
    trailKm: card.strip?.totalKm ?? 0,
    zone:
      card.strip?.zoneStartKm != null && card.strip?.zoneEndKm != null
        ? { fromKm: card.strip.zoneStartKm, toKm: card.strip.zoneEndKm }
        : null,
    pois: [],
    tripCode: card.bookingCode,
    groupSize: card.size,
    dataAt: dataAtIso,
    emergencyContact: card.emergencyContact || null,
    varNo: card.varNumber,
    recoText: card.recommendationLines.join("\n"),
    contentHash: card.contentHash,
  };
}