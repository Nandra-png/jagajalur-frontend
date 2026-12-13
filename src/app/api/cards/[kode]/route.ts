import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/backend";
import { getClientIp, problemJson } from "@/lib/http";
import { checkRateLimit } from "@/lib/session";
import { backendEnabled, getCardByCode } from "@/lib/backend/source";
import { getKartuApiByCode } from "@/lib/store";
import { toCardPayload, toKartuData, type BCard } from "@/lib/backend-adapter";

const CARD_CODE_REGEX = /^[A-Za-z0-9]{10}$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ kode: string }> }
) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`cards:${ip}`, 30, 60 * 1000);
  if (!limit.allowed) {
    return problemJson(
      429,
      "Terlalu banyak permintaan",
      "Coba muat ulang kartu beberapa saat lagi.",
      undefined,
      { "Retry-After": String(limit.retryAfterSec) }
    );
  }

  const { kode } = await context.params;
  if (!CARD_CODE_REGEX.test(kode)) {
    return problemJson(
      400,
      "Kode kartu tidak valid",
      "Kode kartu harus terdiri dari 10 karakter huruf dan angka."
    );
  }

  const result = await backendFetch(`/api/cards/${kode}`, { cookie: null });

  const data = backendEnabled()
    ? await getCardByCode(kode)
    : getKartuApiByCode(kode, refresh);
  if (!data) {
  if (result.status === 404) {
    return problemJson(
      404,
      "Kartu tidak ditemukan",
      `Kartu dengan kode ${kode.toUpperCase()} tidak ditemukan.`
    );
  }
  if (!result.ok) {
    const body = result.data as { title?: string; detail?: string } | null;
    return problemJson(
      result.status,
      body?.title ?? "Gagal memuat kartu",
      body?.detail ?? "Backend menolak permintaan kartu."
    );
  }

  const b = result.data as BCard;
  const payload = toCardPayload(kode, b);

  return NextResponse.json(
    {
      ...toKartuData(kode, b),
      newer_available: b.newer_available,
      newer_text: b.newer_available ? payload.decisionText : undefined,
      needs_check: false,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
