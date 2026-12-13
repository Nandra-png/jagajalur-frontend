import { NextResponse } from "next/server";
import { backendFetch, problemOf } from "@/lib/backend";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backend, backendEnabled } from "@/lib/backend/client";
import { ackAlertById } from "@/lib/store";

/**
 * Konfirmasi pesan darurat oleh pengelola. Backend menyimpan ack ke
 * /api/alerts/:id/ack (butuh sesi pengelola).
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (backendEnabled()) {
    const res = await backend.postEmpty<{ ok: boolean }>(`/api/alerts/${id}/ack`);
    if (!res.ok) {
      if (res.status === 404) {
        return problemJson(404, "Pesan tidak ditemukan", "Pesan darurat tidak ditemukan.");
      }
      if (res.status === 403) {
        return problemJson(403, "Tidak berwenang", "Hanya pengelola gerbang yang bisa mengonfirmasi.");
      }
      return problemJson(
        502,
        "Konfirmasi gagal",
        String(res.problem?.detail ?? "Coba lagi beberapa saat lagi.")
      );
    }
    // The API answers { ok: true } only; there is no alert body to echo back.
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const alert = ackAlertById(id);
  if (!alert) {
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
