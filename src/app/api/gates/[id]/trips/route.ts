import { NextResponse } from "next/server";
import { z } from "zod";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { formatTodayIso } from "@/lib/format";
import { validateTripDates } from "@/lib/trip-dates";
import { backendEnabled, registerTrip, toKartuData } from "@/lib/backend/source";
import { registerTrip as registerDemoTrip, toKartuData as toDemoKartu } from "@/lib/store";

const tripSchema = z.object({
  booking_code: z
    .string()
    .trim()
    .min(2, "Isi kode booking minimal 2 karakter.")
    .max(32, "Kode booking maksimal 32 karakter."),
  size: z.number().int().min(1, "Isi angka 1 sampai 50.").max(50, "Isi angka 1 sampai 50."),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid."),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid."),
  phone: z.string().max(24).optional().default(""),
  consent: z.boolean().optional().default(false),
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

  const parsed = tripSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = issue.message;
    }
    return problemJson(
      400,
      "Input tidak valid",
      "Periksa kembali isian formulir rombongan.",
      { fieldErrors }
    );
  }

  if (parsed.data.end_date < parsed.data.start_date) {
    return problemJson(
      400,
      "Tanggal turun tidak valid",
      "Tanggal turun tidak boleh lebih awal dari tanggal naik.",
      { fieldErrors: { end_date: "Tanggal turun tidak boleh sebelum tanggal naik." } }
    );
  }

  const { id } = await context.params;
  const todayIso = formatTodayIso();
  const dateError = validateTripDates(
    parsed.data.start_date,
    parsed.data.end_date,
    todayIso
  );
  if (dateError) {
    return problemJson(
      400,
      "Tanggal tidak valid",
      "Periksa kembali tanggal naik dan turun.",
      { fieldErrors: dateError }
    );
  }

  const result = backendEnabled()
    ? await registerTrip({
        gateId: id,
        bookingCode: parsed.data.booking_code,
        size: parsed.data.size,
        startDate: parsed.data.start_date,
        endDate: parsed.data.end_date,
        phone: parsed.data.phone,
        consent: parsed.data.consent,
      })
    : registerDemoTrip({
        gateId: id,
        bookingCode: parsed.data.booking_code,
        size: parsed.data.size,
        startDate: parsed.data.start_date,
        endDate: parsed.data.end_date,
        phone: parsed.data.phone,
        consent: parsed.data.consent,
      });

  if (!result.ok) {
    return problemJson(
      result.status,
      result.title,
      result.detail,
      result.fieldErrors ? { fieldErrors: result.fieldErrors } : undefined
    );
  }

  return NextResponse.json(
    {
      trip: result.trip,
      card: result.card,
      kartu: backendEnabled()
        ? toKartuData(result.card, new Date().toISOString())
        : toDemoKartu(result.card),
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
