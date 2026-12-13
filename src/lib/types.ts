import type { PetaNyataData } from "@/components/peta-nyata/types";

export type VolcanoLevel = 1 | 2 | 3 | 4;

export type DecisionType = "buka_penuh" | "buka_sampai" | "tutup";

export type TripStatus = "terdaftar" | "naik" | "turun" | "batal";

export type LngLat = [number, number];

export interface TrailPoi {
  id: string;
  name: string;
  km: number;
  coords: LngLat;
}

export interface ZoneRecommendation {
  id: string;
  varNumber: string;
  dateLabel: string;
  lines: string[];
  punya_jarak: boolean;
  label: string;
  radiusKm: number | null;
  sectorKm: number | null;
  sectorBearingDeg: number | null;
  sectorSpreadDeg: number | null;
  cutKm: [number, number] | null;
  isSimulated: boolean;
}

export interface GateDecision {
  id: string;
  gateId: string;
  zoneId: string;
  trailId?: string;
  levelSeen: VolcanoLevel;
  decision: DecisionType;
  openUntilPoiId: string | null;
  openUntilPoiName: string | null;
  openUntilKm: number | null;
  note: string;
  checkedAt: string; // HH.MM WIB
  checkedAtIso: string;
}

export interface TripRecord {
  id: string;
  gateId: string;
  bookingCode: string;
  size: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: TripStatus;
  bisa_sms: boolean;
  cardCode: string;
  createdAt: string;
}

export interface StripTick {
  id: string;
  name: string;
  km: number;
  leftPct: number;
  position: "first" | "middle" | "last";
  priority?: number;
  showLabel?: boolean;
  row?: 0 | 1;
  labelLeftPct?: number;
  isSmallDot?: boolean;
}

export interface StripComputation {
  totalKm: number;
  openKm: number | null;
  openPct: number;
  zoneStartKm: number | null;
  zoneEndKm: number | null;
  zoneLeftPct: number;
  zoneWidthPct: number;
  hasOverlap: boolean;
  overlapRange: [number, number] | null;
  note: string;
  ariaLabel: string;
  ticks: StripTick[];
  hasSecondRow?: boolean;
}

export interface TripCardPayload {
  code: string;
  gateId: string;
  gateName: string;
  volcanoName: string;
  bookingCode: string;
  size: number;
  startDate: string;
  endDate: string;
  decisionId: string;
  decisionType: DecisionType;
  decisionText: string;
  level: VolcanoLevel;
  levelLabel: string;
  varNumber: string;
  recommendationLines: string[];
  isSimulated: boolean;
  emergencyContact: string;
  /** Frozen data timestamp at the moment the card was issued (HH.MM) */
  dataTimeWib: string;
  createdAtWib: string;
  contentHash: string;
  strip: StripComputation;
}

export interface CardApiResponse {
  card: TripCardPayload;
  newer_available: boolean;
  needs_recheck: boolean;
  latest_decision_text: string | null;
  latest_var_number: string;
  /** When the card was issued. The API sends it; the screen prints it as "data per". */
  issued_at?: string;
}

export interface AlertTargetStatus {
  label: string;
  statusText: string;
  isManager?: boolean;
}

export interface EmergencyAlert {
  id: string;
  code: string;
  gateId: string;
  volcanoShort: string;
  headline: string;
  detail: string;
  shortSummary: string;
  isSimulated: boolean;
  sentAtWib: string;
  sentAtIso: string;
  acked: boolean;
  ackedAtWib: string | null;
  ackMinutes: number | null;
  smsText: string;
  smsChars: number;
  smsSegments: number;
  targets: AlertTargetStatus[];
}

export interface GateSummary {
  id: string;
  shortName: string;
  volcanoName: string;
  gateName: string;
  gateShort: string;
  province: string;
  level: VolcanoLevel;
  levelLabel: string;
  perlu_diperiksa: boolean;
  needs_check: boolean;
  activeTripCount: number;
  hasTrail: boolean;
  isSample: boolean;
  isStale: boolean;
}

export interface GeoFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: Record<string, string | number | boolean | null>;
    geometry:
      | { type: "Point"; coordinates: LngLat }
      | { type: "LineString"; coordinates: LngLat[] }
      | { type: "Polygon"; coordinates: LngLat[][] };
  }>;
}

export interface GateBoardResponse {
  gates: GateSummary[];
  gate: {
    id: string;
    shortName: string;
    volcanoName: string;
    gateName: string;
    gateShort: string;
    province: string;
    emergencyContact: string;
    level: VolcanoLevel;
    levelLabel: string;
    levelSimulated: boolean;
    hasTrail: boolean;
    trailId: string;
    trailFileName: string | null;
    isSample: boolean;
    totalKm: number;
    summit: LngLat | null;
    trailCoords: LngLat[];
    pois: TrailPoi[];
  };
  rekomendasi: ZoneRecommendation;
  decision: GateDecision | null;
  decisionText: string;
  perlu_diperiksa: boolean;
  jalur_berubah: boolean;
  needReason: string;
  strip: StripComputation;
  trailCheck: {
    hasTrail: boolean;
    hasZoneDistance: boolean;
    cutRangeLabel: string | null;
    summarySentence: string;
    poiInZoneIds: string[];
  };
  geojson: {
    zones: GeoFeatureCollection;
    trail: GeoFeatureCollection;
    cut: GeoFeatureCollection;
    contours: GeoFeatureCollection;
  };
  peta: PetaNyataData | null;
  trips: TripRecord[];
  activeAlert: EmergencyAlert | null;
  dataTimeWib: string;
  is_stale: boolean;
  staleSinceWib: string | null;
  /** "contoh" when the board is fed by the in-memory demo seed. */
  dataSource: "contoh" | "magma";
}

export interface AuditLogEntry {
  id: string;
  timeWib: string;
  message: string;
}

export interface ImpactResponse {
  kpis: {
    gatesChecked: number;
    gatesTotal: number;
    activeTripsSms: number;
    activeTripsTotal: number;
    ackMinutesLabel: string;
  };
  logs: AuditLogEntry[];
  gateRows: Array<{
    id: string;
    volcanoName: string;
    gateName: string;
    decisionSummary: string;
    activeTripCount: number;
    perlu_diperiksa: boolean;
  }>;
  dataTimeWib: string;
  is_stale: boolean;
}

export interface OpsHealthResponse {
  status: "ok" | "stale";
  is_stale: boolean;
  dataTimeWib: string;
  routes: Array<{
    route: string;
    intervalMinutes: number;
    lastCheckedWib: string;
    ageMinutes: number;
  }>;
  quotaToday: {
    used: number;
    limit: number;
  };
  consistencyOk: boolean;
}
