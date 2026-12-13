import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getImpactSummary } from "@/lib/backend/source";
import { getImpactSummary as getDemoImpact } from "@/lib/store";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  const impact = backendEnabled() ? await getImpactSummary() : getDemoImpact();

  return NextResponse.json(impact, {
    headers: { "Cache-Control": "no-store" },
  });
}
