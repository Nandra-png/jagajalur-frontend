import { NextResponse } from "next/server";
import { getClientIp, problemJson } from "@/lib/http";
import { checkRateLimit } from "@/lib/session";
import { ackAlertByCode, getAlertByCode } from "@/lib/store";

const ACK_CODE_REGEX = /^[A-Za-z0-9]{10}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ kode: string }> }
) {
  const { kode } = await context.params;
  if (!ACK_CODE_REGEX.test(kode)) {
    return problemJson(
      400,
      "Kode konfirmasi tidak valid",
      "Kode konfirmasi harus 10 karakter huruf dan angka."
    );
  }

  // GET strictly reads without mutating (link previews never count as ack)
  const alert = getAlertByCode(kode);
  if (!alert) {
    return problemJson(
      404,
      "Pesan tidak ditemukan",
      `Pesan darurat dengan kode ${kode.toUpperCase()} tidak ditemukan.`
    );
  }

  return NextResponse.json(
    { alert },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ kode: string }> }
) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`ack:${ip}`, 10, 60 * 1000);
  if (!limit.allowed) {
    return problemJson(
      429,
      "Terlalu banyak konfirmasi",
      "Coba lagi beberapa saat lagi.",
      undefined,
      { "Retry-After": String(limit.retryAfterSec) }
    );
  }

  const { kode } = await context.params;
  if (!ACK_CODE_REGEX.test(kode)) {
    return problemJson(
      400,
      "Kode konfirmasi tidak valid",
      "Kode konfirmasi harus 10 karakter huruf dan angka."
    );
  }

  const alert = ackAlertByCode(kode);
  if (!alert) {
    return problemJson(
      404,
      "Pesan tidak ditemukan",
      `Pesan darurat dengan kode ${kode.toUpperCase()} tidak ditemukan.`
    );
  }

  return NextResponse.json(
    { alert },
    { headers: { "Cache-Control": "no-store" } }
  );
}
