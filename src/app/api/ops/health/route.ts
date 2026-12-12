import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { getOpsHealth } from "@/lib/store";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  return NextResponse.json(getOpsHealth(), {
    headers: { "Cache-Control": "no-store" },
  });
}
