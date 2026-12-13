import { NextResponse } from "next/server";
import { z } from "zod";
import { backendFetch, problemOf } from "@/lib/backend";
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
  const tripId = Number(id);
  if (!Number.isInteger(tripId) || tripId <= 0) {
    return problemJson(404, "Rombongan tidak ditemukan", `Rombongan ${id} tidak terdaftar.`);
  }

  const result = await backendFetch(`/api/trips/${tripId}/status`, {
    method: "POST",
    body: { status: parsed.data.status },
  });

  if (result.status === 401) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  if (!result.ok) {
    const p = problemOf(result, "Rombongan tidak ditemukan", "Backend menolak perubahan status.");
    return problemJson(p.status, p.title, p.detail, p.extra);
  }

  return NextResponse.json(
    { trip: (result.data as { trip?: unknown } | null)?.trip ?? null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
