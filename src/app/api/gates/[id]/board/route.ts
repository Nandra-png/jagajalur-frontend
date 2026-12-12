import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { getGateBoard } from "@/lib/store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  const { id } = await context.params;
  const board = getGateBoard(id);
  if (!board) {
    return problemJson(
      404,
      "Gerbang tidak ditemukan",
      `Gerbang ${id.toUpperCase()} tidak terdaftar.`
    );
  }

  return NextResponse.json(board, {
    headers: { "Cache-Control": "no-store" },
  });
}
