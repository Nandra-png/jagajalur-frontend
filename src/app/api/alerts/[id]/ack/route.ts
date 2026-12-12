import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { ackAlertById } from "@/lib/store";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  const { id } = await context.params;
  const alert = ackAlertById(id);
  if (!alert) {
    return problemJson(
      404,
      "Pesan tidak ditemukan",
      "Pesan darurat tidak ditemukan."
    );
  }

  return NextResponse.json(
    { alert },
    { headers: { "Cache-Control": "no-store" } }
  );
}
