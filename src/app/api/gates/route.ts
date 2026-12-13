import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { backendFetch, BACKEND_SESSION_COOKIE } from "@/lib/backend";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, listGates } from "@/lib/backend/source";
import { getActiveUnackedAlert, listGateSummaries } from "@/lib/store";
import { toGateSummary, type BBoard } from "@/lib/backend-adapter";
import type { GateSummary } from "@/lib/types";

/** Gate yang terlihat hanya gate milik organisasi sesi (backend membatasinya). */
const GATE_IDS = [1, 2, 3];

export async function GET() {
  const store = await cookies();
  if (!store.get(BACKEND_SESSION_COOKIE)) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  const useBackend = backendEnabled();
  const gates = useBackend ? await listGates() : listGateSummaries();
  const needsCheckCount = gates.filter((g) => g.needs_check).length;

  return NextResponse.json(
    {
      gates,
      total: gates.length,
      needs_check_count: needsCheckCount,
      activeAlert: useBackend ? null : getActiveUnackedAlert(),
    },
  const gates: GateSummary[] = [];
  let needsCheckCount = 0;

  for (const id of GATE_IDS) {
    const result = await backendFetch(`/api/gates/${id}/board`);
    if (result.status === 401) {
      return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
    }
    if (!result.ok) continue;
    const b = result.data as BBoard;
    if (b.perlu_diperiksa) needsCheckCount += 1;
    gates.push(
      toGateSummary({
        id: b.gate.id,
        name: b.gate.name,
        volcano_code: b.gate.volcano_code,
        level: b.gate.level,
        level_label: b.gate.level_label,
        is_stale: b.gate.is_stale,
      }, b.rombongan_aktif.length, b.perlu_diperiksa)
    );
  }

  return NextResponse.json(
    { gates, total: gates.length, needs_check_count: needsCheckCount, activeAlert: null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
