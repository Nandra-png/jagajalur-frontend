import { NextResponse } from "next/server";
import { z } from "zod";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, updateTripStatus } from "@/lib/backend/source";
import { updateTripStatus as updateDemoTripStatus } from "@/lib/store";
import type { TripStatus } from "@/lib/types";

const statusSchema = z.object({
  status: z.enum(["naik", "turun", "batal"]),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problemJson(400, "Permintaan tidak valid", "Isi JSON tidak terbaca.");
  }

  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return problemJson(400, "Status tidak valid", "Status harus naik, turun, atau batal.");
  }

  const { id } = await context.params;
  const result = backendEnabled()
    ? await updateTripStatus(id, parsed.data.status as TripStatus)
    : updateDemoTripStatus(id, parsed.data.status);
  if (!result.ok) {
    return problemJson(result.status, "Rombongan tidak ditemukan", result.detail);
  }

  return NextResponse.json(
    { trip: result.trip },
    { headers: { "Cache-Control": "no-store" } }
  );
}
