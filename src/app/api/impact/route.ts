import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getImpactSummary } from "@/lib/backend/source";
import { getImpactSummary as getDemoImpact } from "@/lib/store";
import { backendFetch } from "@/lib/backend";
import { toImpact } from "@/lib/backend-adapter";

/**
 * Aggregate counters for the impact screen.
 *
 * The API serves this publicly and its payload holds no personal data: gate names
 * and four counts. The demo store's version is different — its audit log carries
 * booking codes — so that branch stays behind a session.
 */
export async function GET() {
  if (backendEnabled()) {
    return NextResponse.json(await getImpactSummary(), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  return NextResponse.json(getDemoImpact(), {
    headers: { "Cache-Control": "no-store" },
  });
  const result = await backendFetch("/api/impact");
  if (!result.ok) {
    return NextResponse.json(
      toImpact({ gates: [] }),
      { status: result.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    toImpact(result.data as Parameters<typeof toImpact>[0]),
    { headers: { "Cache-Control": "no-store" } }
  );
}
