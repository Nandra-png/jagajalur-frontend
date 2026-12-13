import { NextResponse } from "next/server";
import { z } from "zod";
import { backendFetch, problemOf } from "@/lib/backend";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, saveGateDecision } from "@/lib/backend/source";
import { saveGateDecision as saveDemoDecision } from "@/lib/store";
import type { VolcanoLevel } from "@/lib/types";
import { toBoard, toGateSummary, type BBoard } from "@/lib/backend-adapter";

const checkSchema = z.object({
  zone_id: z.string().min(1),
  level_seen: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  decision: z.enum(["buka_penuh", "buka_sampai", "tutup"]),
  open_until_poi_id: z.string().optional().nullable(),
  note: z.string().max(1000).optional(),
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

  const parsed = checkSchema.safeParse(body);
  if (!parsed.success) {
    return problemJson(
      400,
      "Input tidak valid",
      "Periksa pilihan keputusan dan titik batas."
    );
  }

  const { id } = await context.params;
  const useBackend = backendEnabled();
  const result = useBackend
    ? await saveGateDecision({
        gateId: id,
        zoneId: parsed.data.zone_id,
        levelSeen: parsed.data.level_seen as VolcanoLevel,
        decision: parsed.data.decision,
        openUntilPoiId: parsed.data.open_until_poi_id,
        note: parsed.data.note,
      })
    : saveDemoDecision({
        gateId: id,
        zoneId: parsed.data.zone_id,
        levelSeen: parsed.data.level_seen as VolcanoLevel,
        decision: parsed.data.decision,
        openUntilPoiId: parsed.data.open_until_poi_id,
        note: parsed.data.note,
      });
  const gateId = Number(id);
  if (!Number.isInteger(gateId) || gateId <= 0) {
    return problemJson(404, "Gerbang tidak ditemukan", `Gerbang ${id} tidak terdaftar.`);
  }

  const zoneId = Number(parsed.data.zone_id);
  const poiId = parsed.data.open_until_poi_id ? Number(parsed.data.open_until_poi_id) : null;

  const result = await backendFetch(`/api/gates/${gateId}/checks`, {
    method: "POST",
    body: {
      zone_id: Number.isInteger(zoneId) ? zoneId : parsed.data.zone_id,
      level_seen: parsed.data.level_seen,
      decision: parsed.data.decision,
      open_until_poi_id: poiId,
    },
  });

  if (result.status === 401) {
    return problemJson(401, "Belum masuk", "Silakan masuk sebagai pengelola.");
  }

  if (!result.ok) {
    const p = problemOf(
      result,
      "Keputusan ditolak",
      "Rekomendasi atau status berubah; muat ulang papan lalu periksa lagi."
    );
    return problemJson(p.status, p.title, p.detail, p.extra);
  }

  const boardResult = await backendFetch(`/api/gates/${gateId}/board`);
  if (!boardResult.ok) {
    return problemJson(502, "Papan gagal dimuat", "Keputusan tersimpan, tetapi papan gagal dimuat ulang.");
  }
  const board = boardResult.data as BBoard;
  const gateSummary = toGateSummary({
    id: board.gate.id,
    name: board.gate.name,
    volcano_code: board.gate.volcano_code,
    level: board.gate.level,
    level_label: board.gate.level_label,
    is_stale: board.gate.is_stale,
  });

  return NextResponse.json(
    { decision: result.data, board: toBoard(board, [gateSummary]) },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
