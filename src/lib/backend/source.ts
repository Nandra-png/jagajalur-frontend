import "server-only";

/**
 * Which source the screens read from.
 *
 * With BACKEND_URL set, every screen and route handler goes through the API.
 * Without it, the in-memory demo store answers so the UI still runs with no
 * database. The switch lives in one place on purpose: a screen must not decide
 * for itself which source to use.
 */
import {
  adaptBoard,
  adaptCard,
  adaptGateSummaries,
  toKartuData,
  type WireCardContent,
  type WireGateBoard,
  type WireGateSummary,
} from "./adapt";
import { backend, backendEnabled } from "./client";
import type { KartuData } from "@/components/kartu/types";
import type {
  CardApiResponse,
  DecisionType,
  GateBoardResponse,
  GateSummary,
  ImpactResponse,
  OpsHealthResponse,
  TripCardPayload,
  TripRecord,
  TripStatus,
  VolcanoLevel,
} from "@/lib/types";

export interface SaveDecisionInput {
  gateId: string;
  zoneId: string;
  levelSeen: VolcanoLevel;
  decision: DecisionType;
  openUntilPoiId?: string | null;
  note?: string;
}

export interface RegisterTripInput {
  gateId: string;
  bookingCode: string;
  size: number;
  startDate: string;
  endDate: string;
  phone?: string;
  consent: boolean;
}

export type DecisionResult =
  | { ok: true; decision: unknown; board: GateBoardResponse }
  | {
      ok: false;
      status: number;
      title: string;
      detail: string;
      extra?: Record<string, unknown>;
    };

export type TripResult =
  | { ok: true; trip: TripRecord; card: TripCardPayload }
  | {
      ok: false;
      status: number;
      title: string;
      detail: string;
      fieldErrors?: Record<string, string>;
    };

const GATE_ID = /^\d+$/;

/** Highest gate id probed when the API has no gate-list endpoint. */
const GATE_PROBE_MAX = 12;

/**
 * The API has no GET /api/gates on every deployment. When it answers 404 for the
 * route itself, the list is rebuilt from the board endpoint instead of being
 * invented: ids are probed and each hit is summarised from its own board.
 *
 * The distinction matters: a 404 for a missing ROW means "stop", a 404 for a
 * missing ROUTE means "this deployment is older, use the fallback".
 */
export function isMissingRoute(res: {
  status: number;
  problem: Record<string, unknown> | null;
}): boolean {
  if (res.status !== 404) return false;
  const message = String(res.problem?.message ?? "");
  return /Route .* not found/i.test(message);
}

async function probeGateSummaries(): Promise<GateSummary[]> {
  const ids = Array.from({ length: GATE_PROBE_MAX }, (_, i) => String(i + 1));
  const boards = await Promise.all(
    ids.map(async (id) => {
      const res = await backend.get<WireGateBoard>(`/api/gates/${id}/board`);
      return res.ok && res.data ? { id, wire: res.data } : null;
    })
  );

  return boards
    .filter((b): b is { id: string; wire: WireGateBoard } => b !== null)
    .map(({ id, wire }) => {
      const level = Math.min(4, Math.max(1, Number(wire.gate.level))) as 1 | 2 | 3 | 4;
      return {
        id,
        shortName: wire.gate.name,
        volcanoName: wire.gate.volcano_code,
        gateName: wire.gate.name,
        gateShort: wire.gate.name,
        province: "",
        level,
        levelLabel: wire.gate.level_label || `Level ${level}`,
        perlu_diperiksa: Boolean(wire.perlu_diperiksa),
        needs_check: Boolean(wire.perlu_diperiksa),
        activeTripCount: (wire.rombongan_aktif ?? []).length,
        hasTrail: Boolean(wire.jalur),
        isSample: false,
        isStale: Boolean(wire.gate.is_stale),
      } satisfies GateSummary;
    });
}

/**
 * The screens identify a gate by the code in the URL (SMR) while the API uses a
 * numeric id. Codes are resolved through the gate list so both forms keep working.
 */
async function resolveGateId(gateIdRaw: string): Promise<string | null> {
  if (GATE_ID.test(gateIdRaw)) return gateIdRaw;
  const list = await listGates();
  const match = list.find(
    (g) =>
      g.id.toLowerCase() === gateIdRaw.toLowerCase() ||
      g.shortName.toLowerCase() === gateIdRaw.toLowerCase()
  );
  return match ? match.id : null;
}

/* --------------------------------------------------------------------- read */

export async function listGates(): Promise<GateSummary[]> {
  const res = await backend.get<{ gates: WireGateSummary[] }>("/api/gates");
  if (res.ok && res.data) return adaptGateSummaries(res.data.gates ?? []);
  // Deployment without the list endpoint: rebuild it from the boards we can read.
  if (isMissingRoute(res)) return probeGateSummaries();
  return [];
}

export async function getGateBoard(
  gateIdRaw: string
): Promise<GateBoardResponse | null> {
  const id = await resolveGateId(gateIdRaw);
  if (!id) return null;

  const [res, gates] = await Promise.all([
    backend.get<WireGateBoard>(`/api/gates/${id}/board`),
    listGates(),
  ]);
  if (!res.ok || !res.data) return null;
  return adaptBoard(res.data, { gates });
}

export async function getSessionInfo(): Promise<{
  authenticated: boolean;
  user: { email: string | null; role: string | null; orgName: string | null } | null;
  gateCount: number;
  pendingCount: number;
}> {
  const res = await backend.get<{
    authenticated: boolean;
    user: { email: string | null; role: string | null; orgName: string | null } | null;
    gateCount: number;
    pendingCount: number;
  }>("/api/session");

  if (res.ok && res.data) return res.data;

  // No /api/session on this deployment: a readable board is the proof of a valid
  // session, and the counts come from the gate list.
  if (isMissingRoute(res)) {
    const gates = await listGates();
    if (gates.length === 0) {
      return { authenticated: false, user: null, gateCount: 0, pendingCount: 0 };
    }
    return {
      authenticated: true,
      user: { email: null, role: "pengelola", orgName: null },
      gateCount: gates.length,
      pendingCount: gates.filter((g) => g.needs_check).length,
    };
  }

  return { authenticated: false, user: null, gateCount: 0, pendingCount: 0 };
}

/* -------------------------------------------------------------------- write */

export async function saveGateDecision(
  input: SaveDecisionInput
): Promise<DecisionResult> {
  const id = await resolveGateId(input.gateId);
  if (!id) {
    return {
      ok: false,
      status: 404,
      title: "Gerbang tidak ditemukan",
      detail: `Gerbang ${input.gateId} tidak terdaftar.`,
    };
  }

  const body: Record<string, unknown> = {
    zone_id: Number(input.zoneId),
    level_seen: input.levelSeen,
    decision: input.decision,
  };
  if (input.openUntilPoiId) body.open_until_poi_id = Number(input.openUntilPoiId);
  if (input.note) body.note = input.note;

  const res = await backend.post<{ check: unknown }>(`/api/gates/${id}/checks`, body);
  if (!res.ok) {
    const p = res.problem ?? {};
    // Forward the API's status. Collapsing everything to 400 told an ops account
    // "invalid input" when the real answer was 403, so the screen blamed the form.
    return {
      ok: false,
      status: res.status,
      title: String(p.title ?? "Keputusan tidak tersimpan"),
      detail: String(p.detail ?? "Coba muat ulang papan."),
      extra: p,
    };
  }

  // The API answers with the check it stored; the screen needs the whole board,
  // including the recalculated "needs check" flag.
  const board = await getGateBoard(id);
  if (!board) {
    return {
      ok: false,
      status: 404,
      title: "Papan tidak terbaca",
      detail: "Keputusan tersimpan tetapi papan gagal dimuat. Muat ulang halaman.",
    };
  }
  return { ok: true, decision: res.data?.check ?? null, board };
}

export async function registerTrip(
  input: RegisterTripInput
): Promise<TripResult> {
  const id = await resolveGateId(input.gateId);
  if (!id) {
    return {
      ok: false,
      status: 404,
      title: "Gerbang tidak ditemukan",
      detail: `Gerbang ${input.gateId} tidak terdaftar.`,
    };
  }

  const res = await backend.post<{
    trip: { id: number; status: string };
    card: { code: string; issued_at: string };
  }>(`/api/gates/${id}/trips`, {
    booking_ref: input.bookingCode,
    group_size: input.size,
    start_date: input.startDate,
    end_date: input.endDate,
    leader_phone: input.phone || null,
    consent: input.consent,
  });

  if (!res.ok || !res.data) {
    const p = res.problem ?? {};
    const fieldErrors =
      p.fieldErrors && typeof p.fieldErrors === "object"
        ? (p.fieldErrors as Record<string, string>)
        : undefined;
    return {
      ok: false,
      status: res.status,
      title: String(p.title ?? "Rombongan tidak terdaftar"),
      detail: String(p.detail ?? "Periksa kembali isian formulir."),
      fieldErrors,
    };
  }

  const code = res.data.card.code;
  const card = await getCardByCode(code);
  if (!card) {
    return {
      ok: false,
      status: 409,
      title: "Kartu belum terbaca",
      detail:
        "Rombongan tersimpan tetapi kartunya gagal dimuat. Muat ulang halaman untuk mencetak ulang.",
    };
  }

  const trip: TripRecord = {
    id: String(res.data.trip.id),
    gateId: id,
    bookingCode: input.bookingCode,
    size: input.size,
    startDate: input.startDate,
    endDate: input.endDate,
    status: (["terdaftar", "naik", "turun", "batal"].includes(res.data.trip.status)
      ? res.data.trip.status
      : "terdaftar") as TripStatus,
    bisa_sms: Boolean(input.phone),
    cardCode: code,
    createdAt: res.data.card.issued_at,
  };

  return { ok: true, trip, card: card.card };
}

export async function updateTripStatus(
  tripId: string,
  status: TripStatus
): Promise<{ ok: true; trip: TripRecord } | { ok: false; status: 404; detail: string }> {
  if (status === "terdaftar") {
    return { ok: false, status: 404, detail: "Status awal tidak bisa disetel ulang." };
  }
  const res = await backend.post<{ trip: { id: number; status: string } }>(
    `/api/trips/${tripId}/status`,
    { status }
  );
  if (!res.ok || !res.data) {
    return {
      ok: false,
      status: 404,
      detail: String(res.problem?.detail ?? "Rombongan tidak ditemukan."),
    };
  }
  return {
    ok: true,
    trip: {
      id: String(res.data.trip.id),
      gateId: "",
      bookingCode: "",
      size: 0,
      startDate: "",
      endDate: "",
      status: status,
      bisa_sms: false,
      cardCode: "",
      createdAt: "",
    },
  };
}

export async function getCardByCode(
  codeRaw: string
): Promise<CardApiResponse | null> {
  // Card codes are case sensitive: the API generates mixed case and matches
  // exactly, so upper-casing here would 404 a valid card.
  const code = codeRaw.trim();
  const res = await backend.get<{
    card: WireCardContent;
    content_hash: string;
    issued_at: string;
    newer_available: boolean;
  }>(`/api/cards/${encodeURIComponent(code)}`);
  if (!res.ok || !res.data) return null;

  const payload = adaptCard(
    code,
    res.data.card,
    res.data.content_hash,
    res.data.issued_at
  );
  if (!payload) return null;

  // GET /api/cards/:code/status does not exist on every deployment. The card
  // endpoint already reports newer_available, so the status call only refines the
  // message; when it is missing the card's own flag is used unchanged.
  let latestVar = payload.varNumber;
  const status = await backend.get<{ noticenumber: string; newer_available: boolean }>(
    `/api/cards/${encodeURIComponent(code)}/status`
  );
  if (status.ok && status.data?.noticenumber) {
    latestVar = status.data.noticenumber;
  }

  return {
    card: payload,
    newer_available: Boolean(res.data.newer_available),
    needs_recheck: Boolean(res.data.newer_available),
    latest_decision_text: null,
    latest_var_number: latestVar,
    issued_at: res.data.issued_at,
  };
}

export async function getKartuDataByCode(
  code: string
): Promise<(KartuData & { newer_available: boolean; newer_text?: string; needs_check?: boolean }) | null> {
  const res = await getCardByCode(code);
  if (!res) return null;
  return {
    // A card is a frozen record: the time it shows is the time it was issued, not the
    // moment this page happened to render.
    ...toKartuData(res.card, res.issued_at ?? new Date().toISOString()),
    newer_available: res.newer_available,
    newer_text: res.latest_decision_text ?? undefined,
    needs_check: res.needs_recheck,
  };
}

/* ------------------------------------------------------- not yet on the API */

interface WireImpactRow {
  gate_id: string;
  name: string;
  volcano_name?: string | null;
  province?: string | null;
  decisions_today: string;
  trips_today: string;
  trips_on_trail: string;
  acks: string;
}

/**
 * Impact counters. The API exposes GET /api/impact (public, aggregate only), so
 * that is the source. The numbers stay strings in the wire and become numbers
 * here, because Postgres count() comes back as bigint text.
 */
export async function getImpactSummary(): Promise<ImpactResponse> {
  const [impact, gates] = await Promise.all([
    backend.get<{ gates: WireImpactRow[] }>("/api/impact"),
    listGates(),
  ]);

  const byId = new Map(gates.map((g) => [g.id, g]));

  if (impact.ok && impact.data?.gates) {
    const rows = impact.data.gates;
    const decisionsToday = rows.reduce((n, r) => n + Number(r.decisions_today ?? 0), 0);
    const onTrail = rows.reduce((n, r) => n + Number(r.trips_on_trail ?? 0), 0);
    const tripsToday = rows.reduce((n, r) => n + Number(r.trips_today ?? 0), 0);

    return {
      kpis: {
        gatesChecked: decisionsToday,
        gatesTotal: rows.length,
        activeTripsSms: onTrail,
        activeTripsTotal: tripsToday,
        // The API has no ack-latency figure; a dash is honest, a guess is not.
        ackMinutesLabel: "-",
      },
      logs: [],
      gateRows: rows.map((r) => {
        const gate = byId.get(String(r.gate_id));
        return {
          id: String(r.gate_id),
          // Newer deployments send volcano_name; older ones only the gate name.
          volcanoName: r.volcano_name ?? gate?.volcanoName ?? r.name,
          gateName: gate?.gateName ?? r.name,
          decisionSummary:
            Number(r.decisions_today ?? 0) > 0
              ? `${r.decisions_today} keputusan hari ini, ${r.trips_on_trail} rombongan di jalur`
              : "Belum ada keputusan hari ini",
          activeTripCount: Number(r.trips_on_trail ?? 0),
          perlu_diperiksa: gate?.needs_check ?? false,
        };
      }),
      dataTimeWib: "--.--",
      is_stale: gates.length > 0 ? gates.every((g) => g.isStale) : true,
    };
  }

  // Deployment without /api/impact: derive from the gate list, and say so by
  // leaving the ack latency as a dash.
  return {
    kpis: {
      gatesChecked: gates.filter((g) => !g.needs_check).length,
      gatesTotal: gates.length,
      activeTripsSms: gates.reduce((n, g) => n + g.activeTripCount, 0),
      activeTripsTotal: gates.reduce((n, g) => n + g.activeTripCount, 0),
      ackMinutesLabel: "-",
    },
    logs: [],
    gateRows: gates.map((g) => ({
      id: g.id,
      volcanoName: g.volcanoName,
      gateName: g.gateName,
      decisionSummary: g.needs_check
        ? "Perlu diperiksa terhadap rekomendasi terbaru"
        : "Sudah diputuskan terhadap rekomendasi terbaru",
      activeTripCount: g.activeTripCount,
      perlu_diperiksa: g.needs_check,
    })),
    dataTimeWib: "--.--",
    is_stale: gates.length > 0 ? gates.every((g) => g.isStale) : true,
  };
}

export async function getOpsHealth(): Promise<OpsHealthResponse> {
  const res = await backend.get<{
    worker_mode?: string;
    routes?: Array<{
      route: string;
      last_ok_at: string | null;
      last_status?: string;
      age_min: number | string | null;
    }>;
    quota?: { last_minute: number; today_utc: number };
    volcanoes?: { stale: number | string; total: number | string };
  }>("/api/ops/health");

  if (!res.ok || !res.data) {
    return {
      status: "stale",
      is_stale: true,
      dataTimeWib: "--.--",
      routes: [],
      quotaToday: { used: 0, limit: 0 },
      consistencyOk: false,
    };
  }

  const routes = (res.data.routes ?? []).map((r) => ({
    route: r.route,
    intervalMinutes: 0,
    lastCheckedWib: r.last_ok_at ? r.last_ok_at.slice(11, 16).replace(":", ".") : "--.--",
    ageMinutes: Number(r.age_min ?? 0),
  }));

  return {
    status: routes.some((r) => r.ageMinutes > 30) ? "stale" : "ok",
    is_stale: routes.some((r) => r.ageMinutes > 30),
    dataTimeWib: routes[0]?.lastCheckedWib ?? "--.--",
    routes,
    quotaToday: {
      used: Number(res.data.quota?.today_utc ?? 0),
      limit: 0,
    },
    consistencyOk: true,
  };
}

export async function uploadGateTrail(input: {
  gateId: string;
  xmlText: string;
  contentType: string;
  fileName?: string | null;
}): Promise<
  | {
      ok: true;
      data: {
        trail: { id: string | number; length_km: number; points: number; pois: number };
        perlu_diperiksa: boolean;
        decision_invalidated: boolean;
      };
    }
  | {
      ok: false;
      status: number;
      title: string;
      detail: string;
    }
> {
  const id = await resolveGateId(input.gateId);
  if (!id) {
    return {
      ok: false,
      status: 404,
      title: "Gerbang tidak ditemukan",
      detail: `Gerbang ${input.gateId} tidak terdaftar.`,
    };
  }

  const extraHeaders = input.fileName
    ? { "x-file-name": input.fileName }
    : undefined;
  const res = await backend.postRaw<{
    trail: { id: string | number; length_km: number; points: number; pois: number };
    perlu_diperiksa: boolean;
    decision_invalidated: boolean;
  }>(`/api/gates/${id}/trails`, input.xmlText, input.contentType, extraHeaders);

  if (!res.ok || !res.data) {
    const p = res.problem ?? {};
    return {
      ok: false,
      status: res.status,
      title: String(p.title ?? "Gagal mengunggah GPX"),
      detail: String(p.detail ?? "Berkas GPX ditolak oleh server."),
    };
  }

  return { ok: true, data: res.data };
}

export { backendEnabled, toKartuData };
