import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { BACKEND_SESSION_COOKIE, backendFetch } from "@/lib/backend";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getOpsHealth } from "@/lib/backend/source";
import { getOpsHealth as getDemoOps } from "@/lib/store";
import { toOpsHealth } from "@/lib/backend-adapter";

export async function GET() {
  const store = await cookies();
  if (!store.get(BACKEND_SESSION_COOKIE)) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  const health = backendEnabled() ? await getOpsHealth() : getDemoOps();

  return NextResponse.json(health, {
    headers: { "Cache-Control": "no-store" },
  });
  const result = await backendFetch("/api/ops/health");
  if (result.status === 401) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }
  if (!result.ok) {
    return problemJson(result.status, "Gagal memuat kesehatan layanan", "Backend menolak permintaan.");
  }

  return NextResponse.json(
    toOpsHealth(result.data as Parameters<typeof toOpsHealth>[0]),
    { headers: { "Cache-Control": "no-store" } }
  );
}
