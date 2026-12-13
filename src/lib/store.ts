import type { KartuData } from "@/components/kartu/types";
import semeruOsmGeoJson from "@/components/peta-nyata/jalur-semeru-osm.json";
import { jalurKm, jarakKm, kmTeks, type LonLat } from "@/components/peta-nyata/geo";
import type { PetaNyataData } from "@/components/peta-nyata/types";
import { parseAndCheckGpx } from "./gpx-cek";
import {
  encryptPhone,
  generateCode,
  normalizeIndonesianPhone,
  sha256Hex,
} from "./crypto";
import {
  computeStrip,
  formatDecisionText,
  formatKm,
  formatTimeWib,
  formatTodayIso,
  OFFICIAL_LEVEL_LABELS,
  smsSegmentCount,
} from "./format";
import {
  buildCircleRing,
  buildContourFeatures,
  buildSectorRing,
  buildTrailCutCoords,
} from "./geo";
import type {
  AuditLogEntry,
  CardApiResponse,
  DecisionType,
  EmergencyAlert,
  GateBoardResponse,
  GateDecision,
  GateSummary,
  GeoFeatureCollection,
  ImpactResponse,
  LngLat,
  OpsHealthResponse,
  TrailPoi,
  TripCardPayload,
  TripRecord,
  TripStatus,
  VolcanoLevel,
  ZoneRecommendation,
} from "./types";

interface InternalGate {
  id: string;
  shortName: string;
  volcanoName: string;
  gateName: string;
  gateShort: string;
  province: string;
  emergencyContact: string;
  level: VolcanoLevel;
  /** True when the level was changed by the dev simulation, not by MAGMA. */
  levelSimulated: boolean;
  hasTrail: boolean;
  trailId: string;
  trailFileName: string | null;
  customRoute?: LngLat[];
  isSample: boolean;
  totalKm: number;
  summit: LngLat | null;
  pois: TrailPoi[];
  zones: Record<string, ZoneRecommendation>;
  activeZoneKey: string;
}

interface InternalTrip extends TripRecord {
  leaderPhoneEnc?: string;
  leaderPhoneHmac?: string;
  consentAtIso?: string;
}

interface StoreState {
  gates: Record<string, InternalGate>;
  decisions: Record<string, GateDecision | null>;
  trips: InternalTrip[];
  cards: Record<string, TripCardPayload>;
  alerts: EmergencyAlert[];
  logs: AuditLogEntry[];
  dataTimeWib: string;
  isStale: boolean;
  staleSinceWib: string | null;
  quotaUsedToday: number;
  /** Where the hazard data came from. "contoh" means the in-memory demo seed. */
  dataSource: "contoh" | "magma";
  /** ISO timestamp of the last successful upstream fetch, null when seeded. */
  lastFetchedAtIso: string | null;
}

const EXTRA_GATES: Array<[string, string, string, string, VolcanoLevel]> = [
  ["RIN-SBL", "G. Rinjani", "Sembalun", "NTB", 1],
  ["RIN-SNR", "G. Rinjani", "Senaru", "NTB", 1],
  ["MBB-SLO", "G. Merbabu", "Selo", "Jawa Tengah", 1],
  ["MBB-SWT", "G. Merbabu", "Suwanting", "Jawa Tengah", 1],
  ["SLM-BBG", "G. Slamet", "Bambangan", "Jawa Tengah", 2],
  ["SDR-KLD", "G. Sindoro", "Kledung", "Jawa Tengah", 1],
  ["SBG-GRG", "G. Sumbing", "Garung", "Jawa Tengah", 1],
  ["GDE-CBD", "G. Gede", "Cibodas", "Jawa Barat", 1],
  ["GDE-GPT", "G. Gede", "Gunung Putri", "Jawa Barat", 1],
  ["CRM-APY", "G. Ciremai", "Apuy", "Jawa Barat", 1],
  ["CRM-LGJ", "G. Ciremai", "Linggarjati", "Jawa Barat", 1],
  ["PPD-CDV", "G. Papandayan", "Camp David", "Jawa Barat", 1],
  ["TGK-JYG", "G. Tangkuban Parahu", "Jayagiri", "Jawa Barat", 1],
  ["KRC-KST", "G. Kerinci", "Kersik Tuo", "Jambi", 2],
  ["DMP-KP4", "G. Dempo", "Kampung IV", "Sumatera Selatan", 2],
  ["TBR-PCS", "G. Tambora", "Pancasila", "NTB", 1],
  ["BTR-TYB", "G. Batur", "Toya Bungkah", "Bali", 1],
  ["IJN-PTD", "G. Ijen", "Paltuding", "Jawa Timur", 1],
  ["RAU-KLB", "G. Raung", "Kalibaru", "Jawa Timur", 2],
  ["ARJ-TRT", "G. Arjuno-Welirang", "Tretes", "Jawa Timur", 1],
  ["LKN-KKS", "G. Lokon", "Kakaskasen", "Sulawesi Utara", 2],
];

function createCardPayload(
  code: string,
  gate: InternalGate,
  zone: ZoneRecommendation,
  decision: GateDecision,
  trip: Pick<InternalTrip, "bookingCode" | "size" | "startDate" | "endDate">,
  frozenDataTimeWib: string,
  createdAtWib: string
): TripCardPayload {
  const decisionText = formatDecisionText(decision, gate.pois);
  const strip = computeStrip(
    gate.totalKm,
    gate.pois,
    decision,
    zone,
    gate.hasTrail
  );
  const base = {
    code,
    gateId: gate.id,
    gateName: gate.gateName,
    volcanoName: gate.volcanoName,
    bookingCode: trip.bookingCode,
    size: trip.size,
    startDate: trip.startDate,
    endDate: trip.endDate,
    decisionId: decision.id,
    decisionType: decision.decision,
    decisionText,
    level: gate.level,
    levelLabel: OFFICIAL_LEVEL_LABELS[gate.level],
    varNumber: zone.varNumber,
    recommendationLines: zone.lines,
    isSimulated: zone.isSimulated,
    emergencyContact: gate.emergencyContact,
    dataTimeWib: frozenDataTimeWib,
    createdAtWib,
  };
  const contentHash = sha256Hex(JSON.stringify(base));
  return {
    ...base,
    contentHash,
    strip,
  };
}

function buildInitialState(): StoreState {
  const todayIso = formatTodayIso();

  const gates: Record<string, InternalGate> = {
    SMR: {
      id: "SMR",
      shortName: "Semeru",
      volcanoName: "G. Semeru",
      gateName: "Gerbang uji Ranupani",
      gateShort: "Gerbang Ranupani",
      province: "Jawa Timur",
      emergencyContact: "0334-000-001 (uji)",
      level: 3,
      levelSimulated: false,
      hasTrail: true,
      trailId: "trail-smr-1",
      trailFileName: "semeru-ranupane-osm.gpx",
      isSample: false,
      totalKm: 13.01,
      summit: [112.922, -8.108],
      pois: [
        { id: "g", name: "Gerbang", km: 0, coords: [112.95, -7.994] },
        { id: "rk", name: "Ranu Kumbolo", km: 6.59, coords: [112.919, -8.049] },
        { id: "pk", name: "Puncak", km: 13.01, coords: [112.922, -8.108] },
      ],
      activeZoneKey: "v1",
      zones: {
        v1: {
          id: "SMR-v1",
          varNumber: "202612101200",
          dateLabel: "10 Des 2026",
          lines: [
            "1. Tidak melakukan aktivitas apapun di sektor tenggara di sepanjang Besuk Kobokan, sejauh 13 km dari puncak (pusat erupsi). Di luar jarak tersebut, masyarakat tidak melakukan aktivitas pada jarak 500 meter dari tepi sungai (sempadan sungai) di sepanjang Besuk Kobokan karena berpotensi terlanda perluasan awan panas dan aliran lahar hingga jarak 17 km dari puncak.",
            "2. Tidak beraktivitas dalam radius 5 Km dari kawah/puncak Gunung Api Semeru karena rawan terhadap bahaya lontaran batu (pijar).",
          ],
          punya_jarak: true,
          label: "radius 5 km",
          radiusKm: 5,
          sectorKm: 13,
          sectorBearingDeg: 135,
          sectorSpreadDeg: 45,
          cutKm: [8.03, 13.01],
          isSimulated: false,
        },
        v2: {
          id: "SMR-v2",
          varNumber: "209912101320",
          dateLabel: "12 Des 2026, 13.20 WIB",
          lines: [
            "[SIMULASI · bukan teks PVMBG] Tidak beraktivitas dalam radius 8 km dari kawah/puncak.",
          ],
          punya_jarak: true,
          label: "radius 8 km",
          radiusKm: 8,
          sectorKm: null,
          sectorBearingDeg: null,
          sectorSpreadDeg: null,
          cutKm: [4.91, 13.01],
          isSimulated: true,
        },
      },
    },
    MRP: {
      id: "MRP",
      shortName: "Marapi",
      volcanoName: "G. Marapi",
      gateName: "Gerbang uji Marapi",
      gateShort: "Gerbang Marapi",
      province: "Sumatera Barat",
      emergencyContact: "0752-000-002 (uji)",
      level: 2,
      levelSimulated: false,
      hasTrail: true,
      trailId: "trail-mrp-1",
      trailFileName: "marapi-uji.gpx",
      isSample: false,
      totalKm: 6.0,
      summit: [100.474, -0.38],
      pois: [
        { id: "g", name: "Gerbang", km: 0, coords: [100.5, -0.333] },
        { id: "mid", name: "Titik uji", km: 2.5, coords: [100.489, -0.353] },
        { id: "pk", name: "Puncak", km: 6.0, coords: [100.474, -0.38] },
      ],
      activeZoneKey: "v1",
      zones: {
        v1: {
          id: "MRP-v1",
          varNumber: "202612092400",
          dateLabel: "9 Des 2026",
          lines: [
            "Masyarakat di sekitar Gunung Marapi dan pendaki/pengunjung/wisatawan agar tidak memasuki dan tidak melakukan kegiatan di dalam wilayah radius 3 km dari pusat aktivitas (Kawah Verbeek) G. Marapi.",
          ],
          punya_jarak: true,
          label: "radius 3 km",
          radiusKm: 3,
          sectorKm: null,
          sectorBearingDeg: null,
          sectorSpreadDeg: null,
          cutKm: [3.0, 6.0],
          isSimulated: false,
        },
      },
    },
    AGU: {
      id: "AGU",
      shortName: "Agung",
      volcanoName: "G. Agung",
      gateName: "Gerbang uji Agung",
      gateShort: "Gerbang Agung",
      province: "Bali",
      emergencyContact: "0363-000-003 (uji)",
      level: 1,
      levelSimulated: false,
      hasTrail: true,
      trailId: "trail-agu-1",
      trailFileName: "agung-uji.gpx",
      isSample: false,
      totalKm: 5.0,
      summit: [115.508, -8.343],
      pois: [
        { id: "g", name: "Gerbang", km: 0, coords: [115.485, -8.304] },
        { id: "mid", name: "Titik uji", km: 2.5, coords: [115.496, -8.323] },
        { id: "pk", name: "Puncak", km: 5.0, coords: [115.508, -8.343] },
      ],
      activeZoneKey: "v1",
      zones: {
        v1: {
          id: "AGU-v1",
          varNumber: "202612100600",
          dateLabel: "10 Des 2026",
          lines: [
            "Masyarakat di sekitar G. Agung dan pendaki/pengunjung/wisatawan agar tidak bermalam dan berkemah di dalam area kawah puncak G. Agung serta selalu mengikuti arahan petugas setempat.",
          ],
          punya_jarak: false,
          label: "",
          radiusKm: null,
          sectorKm: null,
          sectorBearingDeg: null,
          sectorSpreadDeg: null,
          cutKm: null,
          isSimulated: false,
        },
      },
    },
  };

  for (const [code, volcano, gateLabel, province, level] of EXTRA_GATES) {
    gates[code] = {
      id: code,
      shortName: volcano.replace("G. ", ""),
      volcanoName: volcano,
      gateName: `Gerbang uji ${gateLabel}`,
      gateShort: `Gerbang ${gateLabel}`,
      province,
      emergencyContact: "[dari pengelola]",
      level,
      levelSimulated: false,
      hasTrail: false,
      trailId: `trail-${code.toLowerCase()}-0`,
      trailFileName: null,
      isSample: true,
      totalKm: 0,
      // No coordinates were captured for the sample gates; leaving them at a shared
      // placeholder put every volcano on the same spot in Central Java.
      summit: null,
      pois: [],
      activeZoneKey: "v1",
      zones: {
        v1: {
          id: `${code}-v1`,
          varNumber: "202612100600",
          dateLabel: "arsip 10 Des 2026",
          lines: [
            "[DATA CONTOH · bukan teks PVMBG] Rekomendasi belum tersedia untuk gerbang ini.",
          ],
          punya_jarak: false,
          label: "",
          radiusKm: null,
          sectorKm: null,
          sectorBearingDeg: null,
          sectorSpreadDeg: null,
          cutKm: null,
          isSimulated: true,
        },
      },
    };
  }

  const smrDecision: GateDecision = {
    id: "d-smr-1",
    gateId: "SMR",
    zoneId: "SMR-v1",
    trailId: "trail-smr-1",
    levelSeen: 3,
    decision: "buka_sampai",
    openUntilPoiId: "rk",
    openUntilPoiName: "Ranu Kumbolo",
    openUntilKm: 6.59,
    note: "",
    checkedAt: "06.10",
    checkedAtIso: `${todayIso}T06:10:00+07:00`,
  };

  const mrpDecision: GateDecision = {
    id: "d-mrp-1",
    gateId: "MRP",
    zoneId: "MRP-v1",
    trailId: "trail-mrp-1",
    levelSeen: 2,
    decision: "buka_sampai",
    openUntilPoiId: "mid",
    openUntilPoiName: "Titik uji",
    openUntilKm: 2.5,
    note: "",
    checkedAt: "06.25",
    checkedAtIso: `${todayIso}T06:25:00+07:00`,
  };

  const decisions: Record<string, GateDecision | null> = {
    SMR: smrDecision,
    MRP: mrpDecision,
    AGU: null,
  };

  const skipCodes = new Set(["SLM-BBG", "KRC-KST", "RAU-KLB"]);
  const closedCodes = new Set(["LKN-KKS", "DMP-KP4"]);

  EXTRA_GATES.forEach(([code, , , , level], idx) => {
    if (skipCodes.has(code)) {
      decisions[code] = null;
      return;
    }
    const mins = String(5 + (idx % 4) * 10).padStart(2, "0");
    const checkedAt = `06.${mins}`;
    decisions[code] = {
      id: `d-${code.toLowerCase()}`,
      gateId: code,
      zoneId: `${code}-v1`,
      levelSeen: level,
      decision: closedCodes.has(code) ? "tutup" : "buka_penuh",
      openUntilPoiId: null,
      openUntilPoiName: null,
      openUntilKm: null,
      note: "",
      checkedAt,
      checkedAtIso: `${todayIso}T06:${mins}:00+07:00`,
    };
  });

  const encSample = encryptPhone("+6281200000001");

  const trips: InternalTrip[] = [
    {
      id: "t1",
      gateId: "SMR",
      bookingCode: "UJI-001",
      size: 4,
      startDate: todayIso,
      endDate: todayIso,
      status: "naik",
      bisa_sms: true,
      cardCode: "K7Q2MX9RTA",
      createdAt: "07.00",
      leaderPhoneEnc: encSample.ciphertext,
      leaderPhoneHmac: encSample.hmac,
      consentAtIso: `${todayIso}T07:00:00+07:00`,
    },
    {
      id: "t2",
      gateId: "SMR",
      bookingCode: "UJI-002",
      size: 6,
      startDate: todayIso,
      endDate: todayIso,
      status: "terdaftar",
      bisa_sms: false,
      cardCode: "P4N8WD2LHC",
      createdAt: "07.40",
    },
    {
      id: "t3",
      gateId: "MRP",
      bookingCode: "UJI-101",
      size: 3,
      startDate: todayIso,
      endDate: todayIso,
      status: "naik",
      bisa_sms: false,
      cardCode: "R9C3TV6QZE",
      createdAt: "06.50",
    },
    {
      id: "t4",
      gateId: "RIN-SBL",
      bookingCode: "UJI-201",
      size: 5,
      startDate: todayIso,
      endDate: todayIso,
      status: "naik",
      bisa_sms: true,
      cardCode: "V2M9K4LPQX",
      createdAt: "07.15",
      leaderPhoneEnc: encSample.ciphertext,
      leaderPhoneHmac: encSample.hmac,
      consentAtIso: `${todayIso}T07:15:00+07:00`,
    },
    {
      id: "t5",
      gateId: "RIN-SBL",
      bookingCode: "UJI-202",
      size: 2,
      startDate: todayIso,
      endDate: todayIso,
      status: "terdaftar",
      bisa_sms: false,
      cardCode: "W6H3N8BRYT",
      createdAt: "07.30",
    },
    {
      id: "t6",
      gateId: "MBB-SLO",
      bookingCode: "UJI-301",
      size: 7,
      startDate: todayIso,
      endDate: todayIso,
      status: "naik",
      bisa_sms: true,
      cardCode: "X5D7Q2CPZM",
      createdAt: "07.05",
      leaderPhoneEnc: encSample.ciphertext,
      leaderPhoneHmac: encSample.hmac,
      consentAtIso: `${todayIso}T07:05:00+07:00`,
    },
    {
      id: "t7",
      gateId: "GDE-CBD",
      bookingCode: "UJI-401",
      size: 3,
      startDate: todayIso,
      endDate: todayIso,
      status: "naik",
      bisa_sms: false,
      cardCode: "Y8K4T9JWNB",
      createdAt: "07.20",
    },
  ];

  // Seed data is illustrative only: it carries no upstream capture time.
  const DEMO_SEED_TIME_WIB = "12.58";
  const dataSource: StoreState["dataSource"] = "contoh";

  // Frozen card snapshots record the exact data time when the card was created (CHANGELOG #8)
  const cards: Record<string, TripCardPayload> = {
    K7Q2MX9RTA: createCardPayload(
      "K7Q2MX9RTA",
      gates.SMR,
      gates.SMR.zones.v1,
      smrDecision,
      trips[0],
      "07.00",
      "07.00"
    ),
    P4N8WD2LHC: createCardPayload(
      "P4N8WD2LHC",
      gates.SMR,
      gates.SMR.zones.v1,
      smrDecision,
      trips[1],
      "07.40",
      "07.40"
    ),
    R9C3TV6QZE: createCardPayload(
      "R9C3TV6QZE",
      gates.MRP,
      gates.MRP.zones.v1,
      mrpDecision,
      trips[2],
      "06.50",
      "06.50"
    ),
    V2M9K4LPQX: createCardPayload(
      "V2M9K4LPQX",
      gates["RIN-SBL"],
      gates["RIN-SBL"].zones.v1,
      decisions["RIN-SBL"]!,
      trips[3],
      "07.15",
      "07.15"
    ),
    W6H3N8BRYT: createCardPayload(
      "W6H3N8BRYT",
      gates["RIN-SBL"],
      gates["RIN-SBL"].zones.v1,
      decisions["RIN-SBL"]!,
      trips[4],
      "07.30",
      "07.30"
    ),
    X5D7Q2CPZM: createCardPayload(
      "X5D7Q2CPZM",
      gates["MBB-SLO"],
      gates["MBB-SLO"].zones.v1,
      decisions["MBB-SLO"]!,
      trips[5],
      "07.05",
      "07.05"
    ),
    Y8K4T9JWNB: createCardPayload(
      "Y8K4T9JWNB",
      gates["GDE-CBD"],
      gates["GDE-CBD"].zones.v1,
      decisions["GDE-CBD"]!,
      trips[6],
      "07.20",
      "07.20"
    ),
  };

  const logs: AuditLogEntry[] = [
    {
      id: "log-1",
      timeWib: "06.10",
      message: "Semeru dibuka sampai Ranu Kumbolo, terikat ke VAR 202612101200",
    },
    {
      id: "log-2",
      timeWib: "06.25",
      message: "Marapi dibuka sampai Titik uji, terikat ke VAR 202612092400",
    },
    {
      id: "log-3",
      timeWib: "06.50",
      message: "UJI-101 lapor di Marapi, kartu dibuat",
    },
    {
      id: "log-4",
      timeWib: "07.00",
      message: "UJI-001 lapor di Semeru, kartu dibuat (nomor terenkripsi)",
    },
    {
      id: "log-5",
      timeWib: "07.40",
      message: "UJI-002 lapor di Semeru, tanpa nomor",
    },
  ];

  return {
    gates,
    decisions,
    trips,
    cards,
    alerts: [],
    logs,
    dataTimeWib: DEMO_SEED_TIME_WIB,
    isStale: false,
    staleSinceWib: null,
    quotaUsedToday: 612,
    dataSource,
    lastFetchedAtIso: null,
  };
}

const globalForStore = globalThis as unknown as {
  __jagajalurStoreV3?: StoreState;
};

function getStore(): StoreState {
  if (!globalForStore.__jagajalurStoreV3) {
    globalForStore.__jagajalurStoreV3 = buildInitialState();
  }
  return globalForStore.__jagajalurStoreV3;
}

function activeZoneOf(gate: InternalGate): ZoneRecommendation {
  return gate.zones[gate.activeZoneKey] ?? Object.values(gate.zones)[0];
}

function needReasonFor(
  gate: InternalGate,
  decision: GateDecision | null
): string {
  const zone = activeZoneOf(gate);
  const todayIso = formatTodayIso();
  if (!decision) return "Belum ada keputusan hari ini.";
  if (decision.trailId !== gate.trailId) {
    return `Garis jalur diganti sejak keputusan ${decision.checkedAt}.`;
  }
  if (decision.zoneId !== zone.id) {
    return `Rekomendasi berubah sejak keputusan ${decision.checkedAt}.`;
  }
  if (decision.levelSeen !== gate.level) {
    return `Status berubah sejak keputusan ${decision.checkedAt}.`;
  }
  if (decision.checkedAtIso.slice(0, 10) !== todayIso) {
    return "Keputusan kemarin sudah kedaluwarsa untuk hari ini.";
  }
  return "";
}

function sanitizeTrip(trip: InternalTrip): TripRecord {
  return {
    id: trip.id,
    gateId: trip.gateId,
    bookingCode: trip.bookingCode,
    size: trip.size,
    startDate: trip.startDate,
    endDate: trip.endDate,
    status: trip.status,
    bisa_sms: trip.bisa_sms,
    cardCode: trip.cardCode,
    createdAt: trip.createdAt,
  };
}

function buildGateGeoJson(gate: InternalGate, zone: ZoneRecommendation) {
  if (!gate.hasTrail || !gate.summit) {
    const empty: GeoFeatureCollection = { type: "FeatureCollection", features: [] };
    return { zones: empty, trail: empty, cut: empty, contours: empty };
  }

  const zoneFeatures: GeoFeatureCollection["features"] = [];

  if (zone.sectorKm && zone.sectorBearingDeg !== null) {
    zoneFeatures.push({
      type: "Feature",
      properties: { kind: "sector", label: `sektor ${zone.sectorKm} km` },
      geometry: {
        type: "Polygon",
        coordinates: [
          buildSectorRing(
            gate.summit!,
            zone.sectorKm,
            zone.sectorBearingDeg,
            zone.sectorSpreadDeg ?? 45
          ),
        ],
      },
    });
  }

  if (zone.radiusKm) {
    zoneFeatures.push({
      type: "Feature",
      properties: { kind: "radius", label: `radius ${zone.radiusKm} km` },
      geometry: {
        type: "Polygon",
        coordinates: [buildCircleRing(gate.summit!, zone.radiusKm)],
      },
    });
  }

  const trailCoords = gate.customRoute ?? gate.pois.map((p) => p.coords);
  const trail: GeoFeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { gateId: gate.id },
        geometry: {
          type: "LineString",
          coordinates: trailCoords,
        },
      },
    ],
  };

  const cutCoords = zone.cutKm ? buildTrailCutCoords(gate.pois, zone.cutKm) : [];
  const cut: GeoFeatureCollection = {
    type: "FeatureCollection",
    features:
      cutCoords.length >= 2
        ? [
            {
              type: "Feature",
              properties: { gateId: gate.id, label: zone.label },
              geometry: {
                type: "LineString",
                coordinates: cutCoords,
              },
            },
          ]
        : [],
  };

  const contours = buildContourFeatures(
    gate.summit!,
    Math.max(gate.totalKm * 0.65, zone.radiusKm ?? 4)
  );

  return {
    zones: { type: "FeatureCollection" as const, features: zoneFeatures },
    trail,
    cut,
    contours,
  };
}

export function listGateSummaries(): GateSummary[] {
  const store = getStore();
  return Object.values(store.gates).map((gate) => {
    const decision = store.decisions[gate.id];
    const reason = needReasonFor(gate, decision);
    const activeTripCount = store.trips.filter(
      (t) =>
        t.gateId === gate.id &&
        (t.status === "naik" || t.status === "terdaftar")
    ).length;

    return {
      id: gate.id,
      shortName: gate.shortName,
      volcanoName: gate.volcanoName,
      gateName: gate.gateName,
      gateShort: gate.gateShort,
      province: gate.province,
      level: gate.level,
      levelLabel: OFFICIAL_LEVEL_LABELS[gate.level],
      perlu_diperiksa: Boolean(reason),
      needs_check: Boolean(reason),
      activeTripCount,
      hasTrail: gate.hasTrail,
      isSample: gate.isSample,
      isStale: store.isStale,
    };
  });
}

export function getActiveUnackedAlert(): EmergencyAlert | null {
  const store = getStore();
  return store.alerts.find((a) => !a.acked) ?? null;
}

function buildPetaNyataForGate(
  gate: InternalGate,
  zone: ZoneRecommendation,
  decision: GateDecision | null,
  perluDiperiksa: boolean
): PetaNyataData | null {
  if (!gate.hasTrail) return null;

  let route: LonLat[];
  let summit: LonLat;
  let pois: PetaNyataData["pois"];
  let totalKm: number;
  let title: string;
  let cutKm: number | null;

  if (gate.customRoute && gate.customRoute.length >= 2) {
    route = gate.customRoute as LonLat[];
    summit = gate.summit as LonLat;
    const J = jalurKm(route);
    totalKm = J.total > 0 ? J.total : gate.totalKm;
    pois = gate.pois.map((p, idx) => ({
      id: p.id,
      name: p.name,
      at: p.coords as LonLat,
      km: p.km,
      kind: idx === 0 ? "gate" : idx === gate.pois.length - 1 ? "top" : "camp",
    }));
    const gateLabel = gate.gateShort.replace(/^Gerbang\s+/i, "");
    title = `${gate.volcanoName} · ${gateLabel}`;
    cutKm = zone.punya_jarak && zone.cutKm ? zone.cutKm[0] : null;
  } else if (gate.id === "SMR") {
    route = semeruOsmGeoJson.features[0].geometry.coordinates as LonLat[];
    summit = [112.92248, -8.1078426];
    const J = jalurKm(route);
    totalKm = J.total;
    const kmOf = (p: LonLat) => J.kmTerdekat(p);
    const rk: LonLat = [112.9194761, -8.0462986];
    const kmPos: LonLat = [112.9177174, -8.0876763];
    const arPos: LonLat = [112.9199737, -8.0976748];

    pois = [
      { id: "g", name: "Gerbang Ranu Pane", at: route[0], km: 0, kind: "gate" },
      { id: "rk", name: "Ranu Kumbolo", at: rk, km: kmOf(rk), kind: "camp" },
      { id: "km", name: "Kalimati", at: kmPos, km: kmOf(kmPos), kind: "camp" },
      { id: "ar", name: "Arcopodo", at: arPos, km: kmOf(arPos), kind: "camp" },
      { id: "pk", name: "Puncak Mahameru", at: summit, km: totalKm, kind: "top" },
    ];
    title = "G. Semeru · Ranu Pane";

    if (zone.punya_jarak && zone.radiusKm != null) {
      let foundCut: number | null = null;
      for (let i = 0; i < route.length; i++) {
        if (jarakKm(route[i], summit) <= zone.radiusKm) {
          foundCut = J.cum[i];
          break;
        }
      }
      cutKm = foundCut;
    } else {
      cutKm = null;
    }
  } else {
    route = gate.pois.map((p) => p.coords as LonLat);
    summit = gate.summit as LonLat;
    const J = jalurKm(route);
    totalKm = J.total > 0 ? J.total : gate.totalKm;
    pois = gate.pois.map((p, idx) => ({
      id: p.id,
      name: p.name,
      at: p.coords as LonLat,
      km: p.km,
      kind: idx === 0 ? "gate" : idx === gate.pois.length - 1 ? "top" : "camp",
    }));
    const gateLabel = gate.gateShort.replace(/^Gerbang\s+/i, "");
    title = `${gate.volcanoName} · ${gateLabel}`;
    cutKm = zone.punya_jarak && zone.cutKm ? zone.cutKm[0] : null;
  }

  let open: PetaNyataData["open"];
  let decisionSummary: string;

  if (perluDiperiksa || !decision) {
    open = { km: null, type: null };
    decisionSummary = perluDiperiksa ? "Perlu diperiksa ulang" : "Belum diputuskan";
  } else if (decision.decision === "buka_penuh") {
    open = { km: totalKm, type: "buka_penuh" };
    decisionSummary = "Dibuka penuh sampai puncak";
  } else if (decision.decision === "tutup") {
    open = { km: null, type: "tutup" };
    decisionSummary = "Ditutup hari ini";
  } else {
    const matchedPoi = pois.find((p) => p.id === decision.openUntilPoiId);
    const openKm = matchedPoi ? matchedPoi.km : decision.openUntilKm;
    const openName = matchedPoi?.name ?? decision.openUntilPoiName ?? "titik batas";
    open = { km: openKm, type: "buka_sampai" };
    decisionSummary =
      openKm != null
        ? `Dibuka sampai ${openName} (km ${kmTeks(openKm)})`
        : `Dibuka sampai ${openName}`;
  }

  const sector =
    zone.punya_jarak &&
    zone.sectorKm != null &&
    zone.sectorBearingDeg != null &&
    zone.sectorSpreadDeg != null
      ? {
          fromDeg: zone.sectorBearingDeg - zone.sectorSpreadDeg / 2,
          toDeg: zone.sectorBearingDeg + zone.sectorSpreadDeg / 2,
          km: zone.sectorKm,
        }
      : null;

  const aria =
    cutKm != null
      ? `Peta 3D jalur ${gate.shortName} dari ${pois[0]?.name ?? "Gerbang"} ke ${pois[pois.length - 1]?.name ?? "Puncak"}. Zona ${zone.label} memotong jalur mulai km ${kmTeks(cutKm)}.`
      : `Peta 3D jalur ${gate.shortName}. Rekomendasi tanpa jarak, zona tidak dihitung.`;

  return {
    key: gate.id,
    title,
    subtitle: `${decisionSummary} · ${kmTeks(totalKm)} km jalur`,
    aria,
    route,
    summit,
    pois,
    zone: {
      radiusKm: zone.punya_jarak ? zone.radiusKm : null,
      sector,
      cutKm,
    },
    open,
  };
}

export function getGateBoard(gateIdRaw: string): GateBoardResponse | null {
  const store = getStore();
  const gateId = gateIdRaw.toUpperCase();
  const gate = store.gates[gateId];
  if (!gate) return null;

  const zone = activeZoneOf(gate);
  const decision = store.decisions[gate.id];
  const jalurBerubah = Boolean(decision && decision.trailId !== gate.trailId);
  const needReason = needReasonFor(gate, decision);
  const strip = computeStrip(
    gate.totalKm,
    gate.pois,
    decision,
    zone,
    gate.hasTrail,
    jalurBerubah
  );

  const poiInZoneIds =
    gate.hasTrail && zone.cutKm
      ? gate.pois
          .filter((p) => p.km >= zone.cutKm![0] - 0.001)
          .map((p) => p.id)
      : [];

  const mids = gate.pois.filter((p) => p.km > 0 && p.km < gate.totalKm);
  const summarySentence = !gate.hasTrail
    ? "Status dan rekomendasi tetap tampil. Unggah garis jalur gerbang ini (GPX) agar bagian jalur yang terkena bisa dihitung."
    : zone.cutKm
      ? `Dihitung dari ${zone.label}. ${mids
          .map(
            (p) =>
              `${p.name} (km ${formatKm(p.km)}) ${
                poiInZoneIds.includes(p.id) ? "ikut masuk zona" : "di luar zona"
              }`
          )
          .join(", ")}.`
      : "Tidak ada bagian jalur yang bisa dihitung. Hasil kosong bukan berarti tanpa bahaya; baca teks resminya.";

  const cutRangeLabel =
    gate.hasTrail && zone.cutKm
      ? `km ${formatKm(zone.cutKm[0])}–${formatKm(zone.cutKm[1])}`
      : null;

  const trips = store.trips
    .filter((t) => t.gateId === gate.id && t.status !== "batal")
    .map(sanitizeTrip);

  return {
    gates: listGateSummaries(),
    gate: {
      id: gate.id,
      shortName: gate.shortName,
      volcanoName: gate.volcanoName,
      gateName: gate.gateName,
      gateShort: gate.gateShort,
      province: gate.province,
      emergencyContact: gate.emergencyContact,
      level: gate.level,
      levelLabel: OFFICIAL_LEVEL_LABELS[gate.level],
      levelSimulated: gate.levelSimulated,
      hasTrail: gate.hasTrail,
      trailId: gate.trailId,
      trailFileName: gate.trailFileName,
      isSample: gate.isSample,
      totalKm: gate.totalKm,
      summit: gate.summit,
      trailCoords: gate.customRoute ?? gate.pois.map((p) => p.coords),
      pois: gate.pois,
    },
    rekomendasi: zone,
    decision,
    decisionText: formatDecisionText(decision, gate.pois),
    perlu_diperiksa: Boolean(needReason),
    jalur_berubah: jalurBerubah,
    needReason,
    strip,
    trailCheck: {
      hasTrail: gate.hasTrail,
      hasZoneDistance: gate.hasTrail && zone.punya_jarak && Boolean(zone.cutKm),
      cutRangeLabel,
      summarySentence,
      poiInZoneIds,
    },
    geojson: buildGateGeoJson(gate, zone),
    peta: buildPetaNyataForGate(gate, zone, decision, Boolean(needReason)),
    trips,
    activeAlert: getActiveUnackedAlert(),
    dataTimeWib: store.isStale
      ? store.staleSinceWib ?? store.dataTimeWib
      : store.dataTimeWib,
    is_stale: store.isStale,
    staleSinceWib: store.staleSinceWib,
    dataSource: store.dataSource,
  };
}

export function saveGateDecision(input: {
  gateId: string;
  zoneId: string;
  levelSeen: VolcanoLevel;
  decision: DecisionType;
  openUntilPoiId?: string | null;
  note?: string;
}):
  | { ok: true; decision: GateDecision; board: GateBoardResponse }
  | {
      ok: false;
      status: 400 | 404 | 409;
      title: string;
      detail: string;
      extra?: Record<string, unknown>;
    } {
  const store = getStore();
  const gateId = input.gateId.toUpperCase();
  const gate = store.gates[gateId];
  if (!gate) {
    return {
      ok: false,
      status: 404,
      title: "Gerbang tidak ditemukan",
      detail: `Gerbang ${gateId} tidak terdaftar.`,
    };
  }

  const zone = activeZoneOf(gate);
  if (input.zoneId !== zone.id || input.levelSeen !== gate.level) {
    return {
      ok: false,
      status: 409,
      title: "Rekomendasi atau status berubah",
      detail:
        "Rekomendasi atau status baru saja berubah. Papan dimuat ulang; periksa kembali sebelum menyimpan.",
      extra: {
        latest_zone_id: zone.id,
        latest_var_number: zone.varNumber,
        latest_level: gate.level,
        latest_level_label: OFFICIAL_LEVEL_LABELS[gate.level],
      },
    };
  }

  let openUntilPoiId: string | null = null;
  let openUntilPoiName: string | null = null;
  let openUntilKm: number | null = null;

  if (input.decision === "buka_sampai") {
    if (!gate.hasTrail) {
      return {
        ok: false,
        status: 400,
        title: "Garis jalur belum diunggah",
        detail:
          "Pilihan buka sampai titik batas baru tersedia setelah garis jalur diunggah.",
      };
    }
    const poi = gate.pois.find((p) => p.id === input.openUntilPoiId);
    if (!poi) {
      return {
        ok: false,
        status: 400,
        title: "Titik batas tidak valid",
        detail: "Pilih titik batas yang tersedia pada jalur ini.",
      };
    }
    openUntilPoiId = poi.id;
    openUntilPoiName = poi.name;
    openUntilKm = poi.km;
  }

  const timeWib = formatTimeWib();
  const nowIso = `${formatTodayIso()}T${timeWib.replace(".", ":")}:00+07:00`;
  const decision: GateDecision = {
    id: `d-${gate.id.toLowerCase()}-${Date.now()}`,
    gateId: gate.id,
    zoneId: zone.id,
    trailId: gate.trailId,
    levelSeen: gate.level,
    decision: input.decision,
    openUntilPoiId,
    openUntilPoiName,
    openUntilKm,
    note: (input.note ?? "").trim(),
    checkedAt: timeWib,
    checkedAtIso: nowIso,
  };

  store.decisions[gate.id] = decision;
  store.logs.push({
    id: `log-${Date.now()}`,
    timeWib,
    message: `${gate.shortName}: ${formatDecisionText(
      decision,
      gate.pois
    ).toLowerCase()}, terikat ke VAR ${zone.varNumber}`,
  });

  const board = getGateBoard(gate.id)!;
  return { ok: true, decision, board };
}

export function registerTrip(input: {
  gateId: string;
  bookingCode: string;
  size: number;
  startDate: string;
  endDate: string;
  phone?: string;
  consent: boolean;
}):
  | { ok: true; trip: TripRecord; card: TripCardPayload }
  | {
      ok: false;
      status: 400 | 404 | 409;
      title: string;
      detail: string;
      fieldErrors?: Record<string, string>;
    } {
  const store = getStore();
  const gateId = input.gateId.toUpperCase();
  const gate = store.gates[gateId];
  if (!gate) {
    return {
      ok: false,
      status: 404,
      title: "Gerbang tidak ditemukan",
      detail: `Gerbang ${gateId} tidak terdaftar.`,
    };
  }

  const decision = store.decisions[gate.id];
  const needReason = needReasonFor(gate, decision);
  if (needReason || !decision) {
    return {
      ok: false,
      status: 409,
      title: "Putuskan dulu di papan",
      detail: `${needReason || "Belum ada keputusan hari ini."} Kartu rombongan tidak boleh dibuat sebelum keputusan terbaru disimpan.`,
    };
  }

  // A booking reference identifies one party. Reusing it would let two groups share
  // a card and an SMS target, so a live duplicate is refused.
  const bookingRef = input.bookingCode.trim().toUpperCase();
  const duplicate = store.trips.find(
    (t) => t.gateId === gate.id && t.bookingCode === bookingRef && t.status !== "batal"
  );
  if (duplicate) {
    return {
      ok: false,
      status: 409,
      title: "Kode booking sudah terdaftar",
      detail: `Kode ${bookingRef} sudah dipakai rombongan lain di gerbang ini.`,
      fieldErrors: { booking_code: "Kode booking ini sudah terdaftar." },
    };
  }

  const rawPhone = (input.phone ?? "").trim();
  let encrypted: { ciphertext: string; hmac: string } | null = null;
  if (rawPhone) {
    const normalized = normalizeIndonesianPhone(rawPhone);
    if (!normalized) {
      return {
        ok: false,
        status: 400,
        title: "Nomor tidak valid",
        detail: "Nomor belum lengkap, contoh 0812 3456 7890.",
        fieldErrors: { phone: "Nomor belum lengkap, contoh 0812 3456 7890." },
      };
    }
    if (!input.consent) {
      return {
        ok: false,
        status: 400,
        title: "Persetujuan diperlukan",
        detail: "Centang persetujuan, atau kosongkan nomornya.",
        fieldErrors: {
          consent: "Centang persetujuan, atau kosongkan nomornya.",
        },
      };
    }
    encrypted = encryptPhone(normalized);
  }

  const zone = activeZoneOf(gate);
  const code = generateCode(10);
  const timeWib = formatTimeWib();
  const booking = input.bookingCode.trim().toUpperCase();

  const trip: InternalTrip = {
    id: `t-${Date.now()}`,
    gateId: gate.id,
    bookingCode: booking,
    size: input.size,
    startDate: input.startDate,
    endDate: input.endDate,
    status: "terdaftar",
    bisa_sms: Boolean(encrypted),
    cardCode: code,
    createdAt: timeWib,
    ...(encrypted
      ? {
          leaderPhoneEnc: encrypted.ciphertext,
          leaderPhoneHmac: encrypted.hmac,
          consentAtIso: new Date().toISOString(),
        }
      : {}),
  };

  // Freeze data timestamp at card creation time (CHANGELOG #8)
  const card = createCardPayload(
    code,
    gate,
    zone,
    decision,
    trip,
    timeWib,
    timeWib
  );

  store.trips.push(trip);
  store.cards[code] = card;
  store.logs.push({
    id: `log-${Date.now()}`,
    timeWib,
    message: `${booking} lapor di ${gate.shortName}, kartu dibuat${
      encrypted ? " (nomor terenkripsi)" : ", tanpa nomor"
    }`,
  });

  return { ok: true, trip: sanitizeTrip(trip), card };
}

export function updateTripStatus(
  tripId: string,
  nextStatus: TripStatus
): { ok: true; trip: TripRecord } | { ok: false; status: 404; detail: string } {
  const store = getStore();
  const trip = store.trips.find((t) => t.id === tripId);
  if (!trip) {
    return { ok: false, status: 404, detail: "Rombongan tidak ditemukan." };
  }
  trip.status = nextStatus;
  const timeWib = formatTimeWib();
  const label =
    nextStatus === "naik"
      ? "mulai naik"
      : nextStatus === "turun"
        ? "sudah turun"
        : "dibatalkan";
  store.logs.push({
    id: `log-${Date.now()}`,
    timeWib,
    message: `${trip.bookingCode} ${label}`,
  });
  return { ok: true, trip: sanitizeTrip(trip) };
}

export function getCardByCode(
  codeRaw: string,
  refreshToLatest = false
): CardApiResponse | null {
  const store = getStore();
  const code = codeRaw.toUpperCase();
  let card = store.cards[code];
  if (!card) return null;

  const gate = store.gates[card.gateId];
  const zone = activeZoneOf(gate);
  const currentDecision = store.decisions[gate.id];
  const needReason = needReasonFor(gate, currentDecision);

  const needsRecheck = Boolean(needReason);
  const hasNewerDecision = Boolean(
    !needsRecheck && currentDecision && currentDecision.id !== card.decisionId
  );

  if (refreshToLatest && hasNewerDecision && currentDecision) {
    const nowWib = formatTimeWib();
    const refreshed = createCardPayload(
      card.code,
      gate,
      zone,
      currentDecision,
      {
        bookingCode: card.bookingCode,
        size: card.size,
        startDate: card.startDate,
        endDate: card.endDate,
      },
      nowWib,
      nowWib
    );
    store.cards[code] = refreshed;
    card = refreshed;
    return {
      card,
      newer_available: false,
      needs_recheck: false,
      latest_decision_text: formatDecisionText(currentDecision, gate.pois),
      latest_var_number: zone.varNumber,
    };
  }

  return {
    card,
    newer_available: hasNewerDecision,
    needs_recheck: needsRecheck,
    latest_decision_text: currentDecision
      ? formatDecisionText(currentDecision, gate.pois)
      : null,
    latest_var_number: zone.varNumber,
  };
}

export type KartuApiPayload = KartuData & {
  newer_available: boolean;
  newer_text?: string;
  needs_check?: boolean;
};

function decisionTextWithoutKm(
  decisionType: DecisionType,
  decisionText: string
): string {
  if (decisionType !== "buka_sampai") return decisionText;
  const match = /^(.*) \(km [\d,]+\)$/.exec(decisionText);
  return match ? match[1] : decisionText;
}

function toFrozenIso(dateIso: string, timeWib: string): string {
  const cleanTime = timeWib.replace(".", ":");
  return `${dateIso}T${cleanTime}:00+07:00`;
}

export function toKartuData(card: TripCardPayload): KartuData {
  const store = getStore();
  const gate = store.gates[card.gateId];
  const openUntilKm = card.strip.openKm;
  const zone =
    card.strip.zoneStartKm !== null && card.strip.zoneEndKm !== null
      ? { fromKm: card.strip.zoneStartKm, toKm: card.strip.zoneEndKm }
      : null;
  const pois =
    card.strip.ticks.length > 0
      ? card.strip.ticks.map((t) => ({ name: t.name, km: t.km }))
      : gate
        ? gate.pois.map((p) => ({ name: p.name, km: p.km }))
        : [];

  return {
    code: card.code,
    gateName: card.gateName,
    volcano: card.volcanoName,
    level: card.level,
    levelLabel: card.levelLabel,
    decisionType: card.decisionType,
    decisionText: decisionTextWithoutKm(card.decisionType, card.decisionText),
    openUntilKm,
    trailKm: card.strip.totalKm,
    zone,
    pois,
    tripCode: card.bookingCode,
    groupSize: card.size,
    dataAt: toFrozenIso(card.startDate, card.dataTimeWib),
    emergencyContact: card.emergencyContact,
    varNo: card.varNumber,
    recoText: card.recommendationLines.join("\n\n"),
    contentHash: card.contentHash,
  };
}

export function getKartuApiByCode(
  codeRaw: string,
  refreshToLatest = false
): KartuApiPayload | null {
  const res = getCardByCode(codeRaw, refreshToLatest);
  if (!res) return null;
  return {
    ...toKartuData(res.card),
    newer_available: res.newer_available,
    newer_text: res.latest_decision_text ?? undefined,
    needs_check: res.needs_recheck,
  };
}

export function getAlertByCode(codeRaw: string): EmergencyAlert | null {
  const store = getStore();
  const code = codeRaw.toUpperCase();
  return store.alerts.find((a) => a.code === code) ?? null;
}

export function ackAlertByCode(codeRaw: string): EmergencyAlert | null {
  const store = getStore();
  const code = codeRaw.toUpperCase();
  const alert = store.alerts.find((a) => a.code === code);
  if (!alert) return null;

  if (!alert.acked) {
    const now = new Date();
    const timeWib = formatTimeWib(now);
    const diffMins = Math.max(
      0,
      Math.round((now.getTime() - new Date(alert.sentAtIso).getTime()) / 60000)
    );
    alert.acked = true;
    alert.ackedAtWib = timeWib;
    alert.ackMinutes = diffMins;
    alert.targets = alert.targets.map((t) =>
      t.isManager ? { ...t, statusText: `dikonfirmasi ${timeWib} WIB` } : t
    );
    store.logs.push({
      id: `log-${Date.now()}`,
      timeWib,
      message: `Pengelola mengonfirmasi pesan ${alert.code}`,
    });
  }

  return alert;
}

export function ackAlertById(alertId: string): EmergencyAlert | null {
  const store = getStore();
  const alert = store.alerts.find((a) => a.id === alertId);
  if (!alert) return null;
  return ackAlertByCode(alert.code);
}

export function getImpactSummary(): ImpactResponse {
  const store = getStore();
  const gateList = Object.values(store.gates);
  const gatesChecked = gateList.filter(
    (g) => !needReasonFor(g, store.decisions[g.id])
  ).length;
  const activeTrips = store.trips.filter(
    (t) => t.status === "naik" || t.status === "terdaftar"
  );
  const activeTripsSms = activeTrips.filter((t) => t.bisa_sms).length;

  const latestAlert = store.alerts[store.alerts.length - 1] ?? null;
  const ackMinutesLabel = latestAlert
    ? latestAlert.acked
      ? latestAlert.ackMinutes !== null && latestAlert.ackMinutes < 1
        ? "<1 mnt"
        : `${latestAlert.ackMinutes ?? 0} mnt`
      : "menunggu"
    : "—";

  const sortedGates = [...gateList]
    .sort((a, b) => {
      const aNeed = needReasonFor(a, store.decisions[a.id]) ? 1 : 0;
      const bNeed = needReasonFor(b, store.decisions[b.id]) ? 1 : 0;
      return bNeed - aNeed || b.level - a.level || a.volcanoName.localeCompare(b.volcanoName);
    })
    .slice(0, 8);

  const gateRows = sortedGates.map((g) => {
    const decision = store.decisions[g.id];
    const reason = needReasonFor(g, decision);
    const activeCount = store.trips.filter(
      (t) => t.gateId === g.id && (t.status === "naik" || t.status === "terdaftar")
    ).length;
    return {
      id: g.id,
      volcanoName: g.volcanoName,
      gateName: g.gateShort,
      decisionSummary: reason
        ? "Perlu diperiksa"
        : `${formatDecisionText(decision, g.pois)} · ${decision?.checkedAt ?? ""} WIB`,
      activeTripCount: activeCount,
      perlu_diperiksa: Boolean(reason),
    };
  });

  return {
    kpis: {
      gatesChecked,
      gatesTotal: gateList.length,
      activeTripsSms,
      activeTripsTotal: activeTrips.length,
      ackMinutesLabel,
    },
    logs: [...store.logs].reverse(),
    gateRows,
    dataTimeWib: store.isStale
      ? store.staleSinceWib ?? store.dataTimeWib
      : store.dataTimeWib,
    is_stale: store.isStale,
  };
}

export function getOpsHealth(): OpsHealthResponse {
  const store = getStore();
  const timeWib = store.isStale
    ? store.staleSinceWib ?? store.dataTimeWib
    : store.dataTimeWib;
  return {
    status: store.isStale ? "stale" : "ok",
    is_stale: store.isStale,
    dataTimeWib: timeWib,
    routes: [
      {
        route: "volcano/list",
        intervalMinutes: 2,
        lastCheckedWib: timeWib,
        ageMinutes: store.isStale ? 18 : 1,
      },
      {
        route: "volcano/ven",
        intervalMinutes: 2,
        lastCheckedWib: timeWib,
        ageMinutes: store.isStale ? 18 : 1,
      },
      {
        route: "volcano/var",
        intervalMinutes: 10,
        lastCheckedWib: timeWib,
        ageMinutes: store.isStale ? 24 : 4,
      },
    ],
    quotaToday: {
      used: store.quotaUsedToday,
      limit: 4500,
    },
    consistencyOk: true,
  };
}

// Dev / CLI simulation helpers (PRD §6 — CLI only, no UI button)
export function simulateRecoChange(gateIdRaw = "SMR", radiusKm = 8): EmergencyAlert | null {
  const store = getStore();
  const gateId = gateIdRaw.toUpperCase();
  const gate = store.gates[gateId];
  if (!gate) return null;

  if (gateId === "SMR" && radiusKm === 8) {
    gate.activeZoneKey = "v2";
  } else {
    const startCut = Math.max(0, Number((gate.totalKm - radiusKm).toFixed(2)));
    const simKey = `sim-${radiusKm}`;
    gate.zones[simKey] = {
      id: `${gate.id}-${simKey}`,
      varNumber: `20991210${formatTimeWib().replace(".", "")}`,
      dateLabel: `12 Des 2026, ${formatTimeWib()} WIB`,
      lines: [
        `[SIMULASI · bukan teks PVMBG] Tidak beraktivitas dalam radius ${radiusKm} km dari kawah/puncak.`,
      ],
      punya_jarak: true,
      label: `radius ${radiusKm} km`,
      radiusKm,
      sectorKm: null,
      sectorBearingDeg: null,
      sectorSpreadDeg: null,
      cutKm: [startCut, gate.totalKm],
      isSimulated: true,
    };
    gate.activeZoneKey = simKey;
  }

  const zone = activeZoneOf(gate);
  const activeTrips = store.trips.filter(
    (t) => t.gateId === gate.id && (t.status === "naik" || t.status === "terdaftar")
  );
  const smsTargets = activeTrips.filter((t) => t.bisa_sms);
  const shortSummary =
    activeTrips
      .map(
        (t) =>
          `${t.bookingCode} ${t.bisa_sms ? "dapat SMS" : "dijangkau petugas"}`
      )
      .join(", ") + ".";

  const firstCardCode = smsTargets[0]?.cardCode ?? "K7Q2MX9RTA";
  const timeWib = "13.20";
  const smsText = `JagaJalur: rekomendasi PVMBG utk ${gate.volcanoName} berubah ${timeWib} WIB (SIMULASI). Keputusan gerbang diperiksa ulang. Kartu: jagajalur.test/k/${firstCardCode}. Sumber: MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi.`;
  const code = generateCode(10);

  const alert: EmergencyAlert = {
    id: `alert-${Date.now()}`,
    code,
    gateId: gate.id,
    volcanoShort: gate.shortName,
    headline: `${gate.shortName}: km ${formatKm(zone.cutKm?.[0] ?? 0)}–${formatKm(
      zone.cutKm?.[1] ?? gate.totalKm
    )} kini masuk zona`,
    detail: `Titik batas sebelumnya ikut terkena perubahan zona. Keputusan pagi gugur. ${shortSummary}`,
    shortSummary,
    isSimulated: true,
    sentAtWib: timeWib,
    sentAtIso: new Date().toISOString(),
    acked: false,
    ackedAtWib: null,
    ackMinutes: null,
    smsText,
    smsChars: smsText.length,
    smsSegments: smsSegmentCount(smsText),
    targets: [
      {
        label: "Pengelola",
        statusText: "menunggu konfirmasi",
        isManager: true,
      },
      ...activeTrips.map((t) => ({
        label: t.bookingCode,
        statusText: t.bisa_sms ? "SMS antre" : "tanpa nomor · petugas",
      })),
    ],
  };

  store.alerts.push(alert);
  store.dataTimeWib = timeWib;
  store.logs.push(
    {
      id: `log-${Date.now()}-a`,
      timeWib,
      message: `SIMULASI: VAR uji radius ${radiusKm} km, keputusan ${gate.shortName} gugur`,
    },
    {
      id: `log-${Date.now()}-b`,
      timeWib,
      message: `Pesan ke pengelola; SMS antre ke ${
        smsTargets.map((t) => t.bookingCode).join(", ") || "—"
      }`,
    }
  );
  return alert;
}

export function simulateLevelChange(
  gateIdRaw: string,
  level: VolcanoLevel
): boolean {
  const store = getStore();
  const gate = store.gates[gateIdRaw.toUpperCase()];
  if (!gate) return false;
  gate.level = level;
  gate.levelSimulated = true;
  store.logs.push({
    id: `log-${Date.now()}`,
    timeWib: formatTimeWib(),
    message: `SIMULASI: status ${gate.shortName} berubah ke ${OFFICIAL_LEVEL_LABELS[level]}`,
  });
  return true;
}

export function setStoreStale(stale: boolean): void {
  const store = getStore();
  store.isStale = stale;
  store.staleSinceWib = stale ? store.dataTimeWib : null;
}

export function uploadGateTrail(input: {
  gateId: string;
  xmlText: string;
  byteLength: number;
  fileName?: string | null;
}):
  | {
      ok: true;
      trail: { id: string; length_km: number; points: number; pois: number };
      perlu_diperiksa: true;
      decision_invalidated: boolean;
    }
  | {
      ok: false;
      status: 400 | 404;
      title: string;
      detail: string;
    } {
  const store = getStore();
  const gateId = input.gateId.toUpperCase();
  const gate = store.gates[gateId];
  if (!gate) {
    return {
      ok: false,
      status: 404,
      title: "Gerbang tidak ditemukan",
      detail: `Gerbang ${gateId} tidak terdaftar.`,
    };
  }

  const parsed = parseAndCheckGpx(input.xmlText, gate.summit, input.byteLength);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      title: "Berkas GPX tidak valid",
      detail: parsed.serverDetail,
    };
  }

  const totalKmRounded = Number(parsed.totalKm.toFixed(2));
  const pois: TrailPoi[] = [];

  if (parsed.namedPois.length > 0) {
    const firstPoi = parsed.namedPois[0];
    if (firstPoi.km > 0.15) {
      pois.push({
        id: "g",
        name: "Gerbang",
        km: 0,
        coords: parsed.points[0],
      });
    }
    for (const wp of parsed.namedPois) {
      pois.push({
        id: wp.id,
        name: wp.name,
        km: wp.km,
        coords: wp.coords,
      });
    }
    const lastPoi = pois[pois.length - 1];
    if (!lastPoi || totalKmRounded - lastPoi.km > 0.15) {
      pois.push({
        id: "pk",
        name: "Puncak",
        km: totalKmRounded,
        coords: parsed.points[parsed.points.length - 1],
      });
    }
  } else {
    pois.push(
      { id: "g", name: "Gerbang", km: 0, coords: parsed.points[0] },
      {
        id: "pk",
        name: "Puncak",
        km: totalKmRounded,
        coords: parsed.points[parsed.points.length - 1],
      }
    );
  }

  const newTrailId = `trail-${gate.id.toLowerCase()}-${Date.now()}`;
  gate.hasTrail = true;
  gate.trailId = newTrailId;
  gate.trailFileName = input.fileName || `${gate.id.toLowerCase()}-jalur.gpx`;
  gate.totalKm = totalKmRounded;
  gate.customRoute = parsed.points;
  gate.pois = pois;

  // Recompute zone cut range on the new trail
  const J = jalurKm(parsed.points as LonLat[]);
  const summitRef = gate.summit as LonLat | null;
  for (const zone of Object.values(gate.zones)) {
    if (zone.punya_jarak && zone.radiusKm != null && summitRef) {
      let firstCutKm: number | null = null;
      let lastCutKm: number | null = null;
      for (let i = 0; i < parsed.points.length; i++) {
        if (jarakKm(parsed.points[i] as LonLat, summitRef) <= zone.radiusKm) {
          if (firstCutKm === null) firstCutKm = J.cum[i];
          lastCutKm = J.cum[i];
        }
      }
      zone.cutKm =
        firstCutKm !== null && lastCutKm !== null
          ? [Number(firstCutKm.toFixed(2)), Number(lastCutKm.toFixed(2))]
          : null;
    }
  }

  const decisionInvalidated = Boolean(store.decisions[gate.id]);
  store.logs.push({
    id: `log-${Date.now()}`,
    timeWib: formatTimeWib(),
    message: `${gate.shortName}: garis jalur diperbarui (${formatKm(totalKmRounded)} km)${
      decisionInvalidated ? ", keputusan lama gugur" : ""
    }`,
  });

  return {
    ok: true,
    trail: {
      id: newTrailId,
      length_km: totalKmRounded,
      points: parsed.points.length,
      pois: pois.length,
    },
    perlu_diperiksa: true,
    decision_invalidated: decisionInvalidated,
  };
}

export function resetStore(): void {
  globalForStore.__jagajalurStoreV3 = buildInitialState();
}
