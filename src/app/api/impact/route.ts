import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getImpactSummary } from "@/lib/backend/source";
import { getImpactSummary as getDemoImpact } from "@/lib/store";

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
}
