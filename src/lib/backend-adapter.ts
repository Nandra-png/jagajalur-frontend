import { computeStrip } from "@/lib/format";
import type {
  DecisionType,
  EmergencyAlert,
  GateBoardResponse,
  GateDecision,
  GateSummary,
  GeoFeatureCollection,
  ImpactResponse,
  LngLat,
  OpsHealthResponse,
  TripCardPayload,
  TripRecord,
  TripStatus,
  VolcanoLevel,
  ZoneRecommendation,
} from "@/lib/types";

/**
 * Adapter bentuk data: backend JagaJalur (angka, snake_case, ringkas)
 * -> tipe UI frontend (string, camelCase, lengkap untuk komponen).
 *
 * Semua nilai turunan yang butuh rumus (pita jalur, ringkasan) memakai
 * fungsi yang SUDAH ada di frontend (computeStrip) supaya satu sumber logika.
 */

// ------------------------------------------------------------------ waktu

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** ISO UTC -> "HH.MM" WIB. */
export function isoToWib(iso: string | null | undefined): string {
  if (!iso) return "-";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "-";
  const d = new Date(t + WIB_OFFSET_MS);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}.${mm}`;
}

/** ISO UTC -> "YYYY-MM-DD" WIB. */
export function isoToWibDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ bentuk backend

export interface BBoard {
  gate: {
    id: number;
    name: string;
    volcano_code: string;
    level: number;
    level_label: string;
    is_stale: boolean;
    stale_after: string | null;
    data_fetched_at: string | null;
  };
  rekomendasi: {
    text: string;
    noticenumber: string;
    tanggal: string | null;
    punya_jarak: boolean;
  };
  zona: { id: number; geojson: unknown } | null;
  jalur: {
    id: number;
    name: string;
    length_km: number;
    geojson: unknown;
    poi: Array<{ id: number; name: string; km: number; geojson: { type: string; coordinates: LngLat } }>;
  } | null;
  potongan: Array<{
    part_id: number;
    kind: string;
    label: string;
    noticenumber: string;
    from_km: number;
    to_km: number;
    length_km: number;
    geojson: unknown;
  }>;
  keputusan: {
    id: number;
    decision: string;
    zone_id: number;
    level_seen: number;
    open_until_poi_id: number | null;
    checked_at: string;
  } | null;
  perlu_diperiksa: boolean;
  rombongan_aktif: Array<{
    id: number;
    booking_ref: string;
    group_size: number;
    status: string;
    bisa_sms: boolean;
  }>;
  data_time: Array<{ route: string; last_ok_at: string | null }>;
  atribusi: string;
}

export interface BGate {
  id: number;
  name: string;
  volcano_code: string;
  level: number;
  level_label: string;
  is_stale: boolean;
}

export interface BCard {
  card: Record<string, unknown>;
  content_hash: string;
  issued_at: string;
  newer_available: boolean;
}

// ------------------------------------------------------------------ alat

export function levelOf(n: number): VolcanoLevel {
  return (n >= 1 && n <= 4 ? n : 1) as VolcanoLevel;
}

export function decisionOf(s: string | null | undefined): DecisionType {
  return s === "buka_penuh" || s === "buka_sampai" || s === "tutup" ? s : "tutup";
}

export function tripStatusOf(s: string): TripStatus {
  if (s === "naik" || s === "turun" || s === "batal") return s;
  return "terdaftar";
}

const EMPTY_FC: GeoFeatureCollection = { type: "FeatureCollection", features: [] };

function asFc(v: unknown): GeoFeatureCollection {
  if (v && typeof v === "object" && (v as { type?: string }).type === "FeatureCollection") {
    return v as GeoFeatureCollection;
  }
  return EMPTY_FC;
}

function lineCoords(v: unknown): LngLat[] {
  const g = v as { type?: string; coordinates?: unknown } | null;
  if (g?.type === "LineString" && Array.isArray(g.coordinates)) return g.coordinates as LngLat[];
  return [];
}

// ------------------------------------------------------------------ gerbang

export function toGateSummary(g: BGate, activeTripCount = 0, needsCheck = false): GateSummary {
  return {
    id: String(g.id),
    shortName: g.volcano_code,
    volcanoName: g.volcano_code,
    gateName: g.name,
    gateShort: g.name,
    province: "",
    level: levelOf(g.level),
    levelLabel: g.level_label,
    perlu_diperiksa: needsCheck,
    needs_check: needsCheck,
    activeTripCount,
    hasTrail: true,
    isSample: false,
    isStale: g.is_stale,
  };
}

export function toDecision(b: BBoard, poiNames: Map<number, string>): GateDecision | null {
  const k = b.keputusan;
  if (!k) return null;
  const poiId = k.open_until_poi_id;
  return {
    id: String(k.id),
    gateId: String(b.gate.id),
    zoneId: String(k.zone_id),
    levelSeen: levelOf(k.level_seen),
    decision: decisionOf(k.decision),
    openUntilPoiId: poiId ? String(poiId) : null,
    openUntilPoiName: poiId ? poiNames.get(poiId) ?? null : null,
    openUntilKm: null,
    note: "",
    checkedAt: isoToWib(k.checked_at),
    checkedAtIso: k.checked_at,
  };
}

export function toRekomendasi(b: BBoard): ZoneRecommendation {
  const p = b.potongan[0];
  const cut: [number, number] | null = p ? [p.from_km, p.to_km] : null;
  return {
    id: String(b.zona?.id ?? p?.part_id ?? 0),
    varNumber: b.rekomendasi.noticenumber,
    dateLabel: isoToWibDate(b.rekomendasi.tanggal),
    lines: b.rekomendasi.text.split("\n"),
    punya_jarak: b.rekomendasi.punya_jarak,
    label: p?.label ?? (b.rekomendasi.punya_jarak ? "zona rekomendasi" : "tanpa jarak"),
    radiusKm: p?.kind === "radius" ? p.to_km : null,
    sectorKm: p?.kind === "sector" ? p.to_km : null,
    sectorBearingDeg: null,
    sectorSpreadDeg: null,
    cutKm: cut,
    isSimulated: false,
  };
}

class GateBoardError extends Error {
  constructor(public kind: "not_found" | "unauthorized", message: string) {
    super(message);
  }
}

export function toBoard(
  b: BBoard,
  gates: GateSummary[],
  alert: EmergencyAlert | null = null
): GateBoardResponse {
  const totalKm = b.jalur?.length_km ?? 0;
  const pois = (b.jalur?.poi ?? []).map((p) => ({
    id: String(p.id),
    name: p.name,
    km: p.km,
    coords: (p.geojson?.coordinates ?? [0, 0]) as LngLat,
  }));
  const poiNames = new Map((b.jalur?.poi ?? []).map((p) => [p.id, p.name]));

  const rekomendasi = toRekomendasi(b);
  const decision = toDecision(b, poiNames);

  if (decision && decision.openUntilPoiId) {
    const poi = pois.find((p) => p.id === decision.openUntilPoiId);
    decision.openUntilKm = poi ? poi.km : null;
  }

  const strip = computeStrip(totalKm, pois, decision, rekomendasi, Boolean(b.jalur));

  const decisionText = !decision
    ? "Belum ada keputusan hari ini."
    : decision.decision === "tutup"
      ? "Jalur ditutup"
      : decision.decision === "buka_penuh"
        ? "Dibuka penuh sampai puncak"
        : decision.openUntilPoiName
          ? `Dibuka sampai ${decision.openUntilPoiName}`
          : "Dibuka sebagian";

  const trips: TripRecord[] = b.rombongan_aktif.map((t) => ({
    id: String(t.id),
    gateId: String(b.gate.id),
    bookingCode: t.booking_ref,
    size: t.group_size,
    startDate: "",
    endDate: "",
    status: tripStatusOf(t.status),
    bisa_sms: t.bisa_sms,
    cardCode: "",
    createdAt: "",
  }));

  const trailFc: GeoFeatureCollection = b.jalur
    ? {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { kind: "trail" },
            geometry: { type: "LineString", coordinates: lineCoords(b.jalur.geojson) },
          },
        ],
      }
    : EMPTY_FC;

  const dataFreshness = b.gate.data_fetched_at ?? b.data_time.find((d) => d.last_ok_at)?.last_ok_at ?? null;

  return {
    gates,
    gate: {
      id: String(b.gate.id),
      shortName: b.gate.volcano_code,
      volcanoName: b.gate.volcano_code,
      gateName: b.gate.name,
      gateShort: b.gate.name,
      province: "",
      emergencyContact: "",
      level: levelOf(b.gate.level),
      levelLabel: b.gate.level_label,
      levelSimulated: false,
      hasTrail: Boolean(b.jalur),
      trailId: b.jalur ? String(b.jalur.id) : `trail-${b.gate.id}-0`,
      trailFileName: b.jalur?.name ?? null,
      isSample: false,
      totalKm,
      summit: pois.length ? pois[pois.length - 1].coords : ([0, 0] as LngLat),
      trailCoords: pois.map((p) => p.coords),
      pois,
    },
    rekomendasi,
    decision,
    decisionText,
    perlu_diperiksa: b.perlu_diperiksa,
    jalur_berubah: false,
    needReason: b.perlu_diperiksa ? "Rekomendasi atau status gunung berubah. Periksa ulang keputusan." : "",
    strip,
    trailCheck: {
      hasTrail: Boolean(b.jalur),
      hasZoneDistance: Boolean(b.jalur) && b.rekomendasi.punya_jarak && Boolean(rekomendasi.cutKm),
      cutRangeLabel: rekomendasi.cutKm
        ? `km ${rekomendasi.cutKm[0].toFixed(2)}–${rekomendasi.cutKm[1].toFixed(2)}`
        : null,
      summarySentence: b.jalur
        ? rekomendasi.cutKm
          ? `Zona ${rekomendasi.label} memotong jalur km ${rekomendasi.cutKm[0].toFixed(2)}–${rekomendasi.cutKm[1].toFixed(2)}.`
          : "Tidak ada bagian jalur yang bisa dihitung. Hasil kosong bukan berarti tanpa bahaya; baca teks resminya."
        : "Garis jalur gerbang ini belum diunggah.",
      poiInZoneIds:
        rekomendasi.cutKm && b.jalur
          ? pois.filter((p) => p.km >= rekomendasi.cutKm![0] - 0.001).map((p) => p.id)
          : [],
    },
    geojson: {
      zones: asFc(b.zona?.geojson),
      trail: trailFc,
      cut: EMPTY_FC,
      contours: EMPTY_FC,
    },
    peta: null,
    trips,
    activeAlert: alert,
    dataTimeWib: isoToWib(dataFreshness),
    is_stale: b.gate.is_stale,
    staleSinceWib: b.gate.is_stale ? isoToWib(b.gate.stale_after) : null,
    dataSource: "magma",
  };
}

export { GateBoardError };

// ------------------------------------------------------------------ kartu

/** Kartu backend (isi beku) -> payload UI + data kartu. */
export function toCardPayload(code: string, c: BCard): TripCardPayload {
  const card = c.card as Record<string, unknown>;
  const rombongan = (card.rombongan ?? {}) as Record<string, unknown>;
  const rekomendasi = (card.rekomendasi ?? {}) as Record<string, unknown>;
  const gunung = String(card.gunung ?? "");
  const keputusan = decisionOf(card.keputusan as string);

  return {
    code,
    gateId: "",
    gateName: String(card.gerbang ?? ""),
    volcanoName: gunung,
    bookingCode: String(rombongan.booking_ref ?? ""),
    size: Number(rombongan.jumlah ?? 0),
    startDate: String(rombongan.mulai ?? ""),
    endDate: String(rombongan.selesai ?? ""),
    decisionId: "",
    decisionType: keputusan,
    decisionText:
      keputusan === "tutup"
        ? "Jalur ditutup"
        : keputusan === "buka_penuh"
          ? "Dibuka penuh"
          : card.buka_sampai
            ? `Dibuka sampai ${String(card.buka_sampai)}`
            : "Dibuka sebagian",
    level: 1,
    levelLabel: String(card.status_label ?? ""),
    varNumber: "",
    recommendationLines: String(rekomendasi.text ?? "").split("\n"),
    isSimulated: false,
    emergencyContact: "",
    dataTimeWib: isoToWib(card.diputuskan_pada as string),
    createdAtWib: isoToWib(c.issued_at),
    contentHash: c.content_hash,
    strip: computeStrip(0, [], null, { ...toRekomendasiEmpty() }, false),
  };
}

function toRekomendasiEmpty(): ZoneRecommendation {
  return {
    id: "0",
    varNumber: "",
    dateLabel: "",
    lines: [],
    punya_jarak: false,
    label: "",
    radiusKm: null,
    sectorKm: null,
    sectorBearingDeg: null,
    sectorSpreadDeg: null,
    cutKm: null,
    isSimulated: false,
  };
}

/** Kartu backend -> bentuk yang dipakai komponen KartuPage / PitaJalur.
 *  Data jalur (panjang, zona, pos, batas buka) diambil dari papan gerbang
 *  terbaru karena isi kartu backend hanya menyimpan teks keputusan. */
export function toKartuData(
  code: string,
  c: BCard,
  board?: GateBoardResponse | null
) {
  const card = c.card as Record<string, unknown>;
  const rombongan = (card.rombongan ?? {}) as Record<string, unknown>;
  const rekomendasi = (card.rekomendasi ?? {}) as Record<string, unknown>;
  const keputusan = decisionOf(card.keputusan as string);

  const trailKm = board?.gate.totalKm ?? 0;
  const pois = board?.gate.pois.map((p) => ({ name: p.name, km: p.km })) ?? [];
  const zone =
    board?.rekomendasi.cutKm
      ? { fromKm: board.rekomendasi.cutKm[0], toKm: board.rekomendasi.cutKm[1] }
      : null;
  const openUntilKm =
    keputusan === "buka_penuh"
      ? trailKm
      : keputusan === "buka_sampai"
        ? board?.decision?.openUntilKm ?? null
        : null;

  return {
    code,
    gateName: String(card.gerbang ?? ""),
    volcano: String(card.gunung ?? ""),
    level: 1,
    levelLabel: String(card.status_label ?? ""),
    decisionType: keputusan,
    decisionText:
      keputusan === "tutup"
        ? "Jalur ditutup"
        : keputusan === "buka_penuh"
          ? "Dibuka penuh"
          : card.buka_sampai
            ? `Dibuka sampai ${String(card.buka_sampai)}`
            : "Dibuka sebagian",
    openUntilKm,
    trailKm,
    zone,
    pois,
    tripCode: String(rombongan.booking_ref ?? ""),
    groupSize: Number(rombongan.jumlah ?? 0),
    dataAt: String(card.diputuskan_pada ?? ""),
    emergencyContact: null,
    varNo: "",
    recoText: String(rekomendasi.text ?? ""),
    contentHash: c.content_hash,
  };
}

// ------------------------------------------------------------------ dampak / ops

export function toImpact(b: {
  gates: Array<{ gate_id: string; name: string; decisions_today: string; trips_today: string; trips_on_trail: string; acks: string }>;
}): ImpactResponse {
  const total = b.gates.length;
  const active = b.gates.reduce((n, g) => n + Number(g.trips_on_trail || 0), 0);
  return {
    kpis: {
      gatesChecked: b.gates.filter((g) => Number(g.decisions_today) > 0).length,
      gatesTotal: total,
      activeTripsSms: 0,
      activeTripsTotal: active,
      ackMinutesLabel: "-",
    },
    logs: [],
    gateRows: b.gates.map((g) => ({
      id: g.gate_id,
      volcanoName: g.name,
      gateName: g.name,
      decisionSummary: `${g.decisions_today} keputusan · ${g.trips_today} rombongan`,
      activeTripCount: Number(g.trips_on_trail || 0),
      perlu_diperiksa: false,
    })),
    dataTimeWib: "-",
    is_stale: false,
  };
}

export function toOpsHealth(b: {
  worker_mode?: string;
  routes?: Array<{ route: string; last_ok_at: string | null; age_min?: string }>;
}): OpsHealthResponse {
  const routes = (b.routes ?? []).map((r) => ({
    route: r.route,
    intervalMinutes: 0,
    lastCheckedWib: isoToWib(r.last_ok_at),
    ageMinutes: Math.round(Number(r.age_min ?? 0)),
  }));
  const stale = routes.some((r) => r.ageMinutes > 3 * 24 * 60);
  return {
    status: stale ? "stale" : "ok",
    is_stale: stale,
    dataTimeWib: routes[0]?.lastCheckedWib ?? "-",
    routes,
    quotaToday: { used: 0, limit: 0 },
    consistencyOk: true,
  };
}
