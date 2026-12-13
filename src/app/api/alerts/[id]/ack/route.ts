import { NextResponse } from "next/server";
import { backendFetch, problemOf } from "@/lib/backend";
import { problemJson } from "@/lib/http";

/**
 * Konfirmasi pesan darurat oleh pengelola. Backend menyimpan ack ke
 * /api/alerts/:id/ack (butuh sesi pengelola).
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const alertId = Number(id);
  if (!Number.isInteger(alertId) || alertId <= 0) {
    return problemJson(
      404,
      "Pesan tidak ditemukan",
      "Pesan darurat tidak ditemukan."
    );
  }

  const result = await backendFetch(`/api/alerts/${alertId}/ack`, {
    method: "POST",
    body: {},
  });

  if (result.status === 401) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }
  if (!result.ok) {
    const p = problemOf(result, "Pesan tidak ditemukan", "Pesan darurat tidak ditemukan.");
    return problemJson(p.status, p.title, p.detail, p.extra);
  }

  return NextResponse.json(
    { alert: result.data },
    { headers: { "Cache-Control": "no-store" } }
  );
}
