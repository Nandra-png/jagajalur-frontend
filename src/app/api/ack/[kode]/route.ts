import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/backend";
import { problemJson } from "@/lib/http";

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
