import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, listGates } from "@/lib/backend/source";
import { getActiveUnackedAlert, listGateSummaries } from "@/lib/store";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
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
    { headers: { "Cache-Control": "no-store" } }
  );
}
