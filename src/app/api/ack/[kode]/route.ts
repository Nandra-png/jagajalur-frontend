import { NextResponse } from "next/server";
import { getClientIp, problemJson } from "@/lib/http";
import { checkRateLimit } from "@/lib/session";
import { adaptDelivery, type WireDelivery } from "@/lib/backend/adapt";
import { BACKEND_URL, backendEnabled } from "@/lib/backend/client";
import { ackAlertByCode, getAlertByCode } from "@/lib/store";
import { backendFetch } from "@/lib/backend";
import { problemJson } from "@/lib/http";

const ACK_CODE_REGEX = /^[A-Za-z0-9]{10}$/;

/**
 * With BACKEND_URL set, the delivery row lives in the API. It is public (the
 * trekker has no account), so the call carries no session cookie.
 */
async function apiDelivery(
  code: string,
  method: "GET" | "POST"
): Promise<{ status: number; body: WireDelivery | Record<string, unknown> | null }> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/ack/${encodeURIComponent(code)}`, {
      method,
      headers: method === "POST" ? { "content-type": "application/json" } : undefined,
      body: method === "POST" ? "{}" : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    let body: WireDelivery | Record<string, unknown> | null = null;
    if (text) {
      try {
        body = JSON.parse(text) as WireDelivery | Record<string, unknown>;
      } catch {
        body = null;
      }
    }
    return { status: res.status, body };
  } catch (err) {
    return {
      status: 503,
      body: { detail: `Tidak dapat menghubungi layanan: ${(err as Error).message}` },
    };
  }
}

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

  if (backendEnabled()) {
    const { status, body } = await apiDelivery(kode, "GET");
    if (status === 404) {
      return problemJson(
        404,
        "Pesan tidak ditemukan",
        `Pesan darurat dengan kode ${kode} tidak ditemukan.`
      );
    }
    if (status === 503 || !body) {
      return problemJson(503, "Layanan tidak menjawab", "Coba lagi beberapa saat lagi.");
    }
    return NextResponse.json(
      { alert: adaptDelivery(kode, body as WireDelivery) },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // GET strictly reads without mutating (link previews never count as ack)
  const alert = getAlertByCode(kode);
  if (!alert) {
  // GET strictly reads without mutating (link previews never count as ack).
  const result = await backendFetch(`/api/ack/${kode}`, { cookie: null });
  if (result.status === 404) {
    return problemJson(
      404,
      "Pesan tidak ditemukan",
      `Pesan darurat dengan kode ${kode.toUpperCase()} tidak ditemukan.`
    );
  }
  if (!result.ok) {
    const body = result.data as { title?: string; detail?: string } | null;
    return problemJson(
      result.status,
      body?.title ?? "Gagal memuat pesan",
      body?.detail ?? "Backend menolak permintaan."
    );
  }

  return NextResponse.json(
    { alert: result.data },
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

  if (backendEnabled()) {
    const posted = await apiDelivery(kode, "POST");
    if (posted.status === 404) {
      return problemJson(
        404,
        "Pesan tidak ditemukan",
        `Pesan darurat dengan kode ${kode} tidak ditemukan.`
      );
    }
    if (posted.status === 409) {
      return problemJson(
        409,
        "Pesan belum bisa dikonfirmasi",
        "Pesan belum terkirim atau sudah gagal."
      );
    }
    if (posted.status === 429) {
      return problemJson(
        429,
        "Terlalu banyak konfirmasi",
        "Coba lagi beberapa saat lagi."
      );
    }
    if (posted.status === 503) {
      return problemJson(503, "Layanan tidak menjawab", "Coba lagi beberapa saat lagi.");
    }

    // Re-read so the screen shows the stored state, not an assumption.
    const fresh = await apiDelivery(kode, "GET");
    if (fresh.status !== 200 || !fresh.body) {
      return problemJson(502, "Konfirmasi tidak terbaca", "Muat ulang halaman ini.");
    }
    return NextResponse.json(
      { alert: adaptDelivery(kode, fresh.body as WireDelivery) },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const alert = ackAlertByCode(kode);
  if (!alert) {
  const result = await backendFetch(`/api/ack/${kode}`, {
    method: "POST",
    cookie: null,
  });
  if (result.status === 404) {
    return problemJson(
      404,
      "Pesan tidak ditemukan",
      `Pesan darurat dengan kode ${kode.toUpperCase()} tidak ditemukan.`
    );
  }
  if (!result.ok) {
    const body = result.data as { title?: string; detail?: string } | null;
    return problemJson(
      result.status,
      body?.title ?? "Gagal mengonfirmasi",
      body?.detail ?? "Backend menolak konfirmasi."
    );
  }

  return NextResponse.json(
    { alert: result.data },
    { headers: { "Cache-Control": "no-store" } }
  );
}
