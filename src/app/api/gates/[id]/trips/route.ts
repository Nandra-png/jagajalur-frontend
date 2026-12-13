import { NextResponse } from "next/server";
import { z } from "zod";
import { backendFetch, problemOf } from "@/lib/backend";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { formatTodayIso } from "@/lib/format";
import { validateTripDates } from "@/lib/trip-dates";
import { backendEnabled, registerTrip, toKartuData } from "@/lib/backend/source";
import { registerTrip as registerDemoTrip, toKartuData as toDemoKartu } from "@/lib/store";
import { toCardPayload, type BCard, toBoard, type BBoard } from "@/lib/backend-adapter";
import { toKartuData } from "@/lib/backend-adapter";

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
  const gateId = Number(id);
  if (!Number.isInteger(gateId) || gateId <= 0) {
    return problemJson(404, "Gerbang tidak ditemukan", `Gerbang ${id} tidak terdaftar.`);
  }

  const result = await backendFetch(`/api/gates/${gateId}/trips`, {
    method: "POST",
    body: {
      booking_ref: parsed.data.booking_code,
      group_size: parsed.data.size,
      start_date: parsed.data.start_date,
      end_date: parsed.data.end_date,
      ...(parsed.data.phone
        ? { leader_phone: parsed.data.phone, consent: parsed.data.consent }
        : {}),
    },
  });

  if (result.status === 401) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  if (!result.ok) {
    const p = problemOf(
      result,
      "Rombongan ditolak",
      "Keputusan gerbang belum sah atau data rombongan tidak valid."
    );
    return problemJson(p.status, p.title, p.detail, p.extra);
  }

  const data = result.data as { trip: { id: number; status: string }; card: { code: string; issued_at: string } };

  // Ambil isi kartu yang dibekukan + papan gerbang (untuk panjang jalur, zona, pos).
  const [cardResult, boardResult] = await Promise.all([
    backendFetch(`/api/cards/${data.card.code}`, { cookie: null }),
    backendFetch(`/api/gates/${gateId}/board`),
  ]);
  const board =
    boardResult.ok && boardResult.data
      ? toBoard(boardResult.data as BBoard, [])
      : null;
  const card = cardResult.ok
    ? toCardPayload(data.card.code, cardResult.data as BCard)
    : null;
  const kartu = cardResult.ok
    ? toKartuData(data.card.code, cardResult.data as BCard, board)
    : undefined;

  return NextResponse.json(
    {
      trip: result.trip,
      card: result.card,
      kartu: backendEnabled()
        ? toKartuData(result.card, new Date().toISOString())
        : toDemoKartu(result.card),
      trip: { id: String(data.trip.id), status: data.trip.status },
      card: card ?? { code: data.card.code },
      kartu,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
