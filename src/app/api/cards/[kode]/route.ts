import { NextResponse } from "next/server";
import { getClientIp, problemJson } from "@/lib/http";
import { checkRateLimit } from "@/lib/session";
import { backendEnabled, getCardByCode } from "@/lib/backend/source";
import { toKartuData } from "@/lib/backend/adapt";
import { getKartuApiByCode } from "@/lib/store";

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

  const url = new URL(request.url);
  const refresh = url.searchParams.get("refresh") === "1";

  // Both sources must answer with the same flat shape: the client merges the JSON
  // straight into the card it renders. The backend branch used to return the nested
  // CardApiResponse instead, so every field the screen reads came back undefined.
  const data = backendEnabled()
    ? await (async () => {
        const res = await getCardByCode(kode);
        if (!res) return null;
        return {
          ...toKartuData(res.card, res.issued_at ?? new Date().toISOString()),
          newer_available: res.newer_available,
          newer_text: res.latest_decision_text ?? undefined,
          needs_check: res.needs_recheck,
        };
      })()
    : getKartuApiByCode(kode, refresh);
  if (!data) {
    return problemJson(
      404,
      "Kartu tidak ditemukan",
      `Kartu dengan kode ${kode.toUpperCase()} tidak ditemukan.`
    );
  }

  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
