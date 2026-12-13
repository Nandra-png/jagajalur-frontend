import { NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { MAX_GPX_BYTES } from "@/lib/gpx-cek";
import { getSessionUser } from "@/lib/session";
import { uploadGateTrail } from "@/lib/store";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  if (user.role !== "pengelola") {
    return problemJson(
      403,
      "Akses ditolak",
      "Hanya akun pengelola yang bisa mengganti garis jalur."
    );
  }

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (
    !contentType.includes("application/gpx+xml") &&
    !contentType.includes("application/xml") &&
    !contentType.includes("text/xml")
  ) {
    return problemJson(
      415,
      "Format tidak didukung",
      "Kirim berkas GPX dengan Content-Type: application/gpx+xml."
    );
  }

  const rawBuffer = await request.arrayBuffer();
  if (rawBuffer.byteLength > MAX_GPX_BYTES) {
    return problemJson(
      413,
      "Berkas terlalu besar",
      "Ukuran berkas GPX melebihi batas 1 MB."
    );
  }

  const xmlText = new TextDecoder("utf-8").decode(rawBuffer);
  const { id } = await context.params;
  const fileName = request.headers.get("x-file-name") || null;

  const result = uploadGateTrail({
    gateId: id,
    xmlText,
    byteLength: rawBuffer.byteLength,
    fileName,
  });

  if (!result.ok) {
    return problemJson(result.status, result.title, result.detail);
  }

  return NextResponse.json(
    {
      trail: result.trail,
      perlu_diperiksa: result.perlu_diperiksa,
      decision_invalidated: result.decision_invalidated,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
