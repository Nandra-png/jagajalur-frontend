import { NextResponse } from "next/server";
import { z } from "zod";
import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, saveGateDecision } from "@/lib/backend/source";
import { saveGateDecision as saveDemoDecision } from "@/lib/store";
import type { VolcanoLevel } from "@/lib/types";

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

  if (!result.ok) {
    return problemJson(
      result.status,
      result.title,
      result.detail,
      result.extra
    );
  }

  return NextResponse.json(
    {
      decision: result.decision,
      board: result.board,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
