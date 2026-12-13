import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getOpsHealth } from "@/lib/backend/source";
import { getOpsHealth as getDemoOps } from "@/lib/store";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  const health = backendEnabled() ? await getOpsHealth() : getDemoOps();

  return NextResponse.json(health, {
    headers: { "Cache-Control": "no-store" },
  });
}
