import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/backend";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getGateBoard } from "@/lib/backend/source";
import { getActiveUnackedAlert, getGateBoard as getDemoBoard } from "@/lib/store";
import { toBoard, toGateSummary, type BBoard } from "@/lib/backend-adapter";

/**
 * Board for one gate. With BACKEND_URL the answer comes from the API; otherwise
 * the in-memory demo store answers so the UI still runs without a database.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const gateId = Number(id);
  if (!Number.isInteger(gateId) || gateId <= 0) {
    return problemJson(
      404,
      "Gerbang tidak ditemukan",
      `Gerbang ${id.toUpperCase()} tidak terdaftar.`
    );
  }

  const { id } = await context.params;
  const useBackend = backendEnabled();
  const board = useBackend ? await getGateBoard(id) : getDemoBoard(id);
  if (!board) {
  const result = await backendFetch(`/api/gates/${gateId}/board`);

  if (result.status === 401) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }
  if (result.status === 404) {
    return problemJson(
      404,
      "Gerbang tidak ditemukan",
      `Gerbang ${id.toUpperCase()} tidak terdaftar.`
    );
  }
  if (!result.ok) {
    const body = result.data as { title?: string; detail?: string } | null;
    return problemJson(
      result.status,
      body?.title ?? "Gagal memuat papan",
      body?.detail ?? "Backend menolak permintaan papan gerbang."
    );
  }

  const board = result.data as BBoard;
  const gateSummary = toGateSummary({
    id: board.gate.id,
    name: board.gate.name,
    volcano_code: board.gate.volcano_code,
    level: board.gate.level,
    level_label: board.gate.level_label,
    is_stale: board.gate.is_stale,
  });

  // The API keeps alerts on their own endpoint; the demo store keeps one inside.
  if (!useBackend) board.activeAlert = getActiveUnackedAlert();

  return NextResponse.json(board, {
  return NextResponse.json(toBoard(board, [gateSummary]), {
    headers: { "Cache-Control": "no-store" },
  });
}
