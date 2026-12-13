import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getGateBoard } from "@/lib/backend/source";
import { getActiveUnackedAlert, getGateBoard as getDemoBoard } from "@/lib/store";

/**
 * Board for one gate. With BACKEND_URL the answer comes from the API; otherwise
 * the in-memory demo store answers so the UI still runs without a database.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  const { id } = await context.params;
  const useBackend = backendEnabled();
  const board = useBackend ? await getGateBoard(id) : getDemoBoard(id);
  if (!board) {
    return problemJson(
      404,
      "Gerbang tidak ditemukan",
      `Gerbang ${id.toUpperCase()} tidak terdaftar.`
    );
  }

  // The API keeps alerts on their own endpoint; the demo store keeps one inside.
  if (!useBackend) board.activeAlert = getActiveUnackedAlert();

  return NextResponse.json(board, {
    headers: { "Cache-Control": "no-store" },
  });
}
