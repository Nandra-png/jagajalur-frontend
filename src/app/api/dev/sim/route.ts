import { problemJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import {
  resetStore,
  setStoreStale,
  simulateLevelChange,
  simulateRecoChange,
} from "@/lib/store";
import type { VolcanoLevel } from "@/lib/types";

const simSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reco"),
    gateId: z.string().default("SMR"),
    radiusKm: z.number().min(1).max(25).default(8),
  }),
  z.object({
    action: z.literal("level"),
    gateId: z.string().default("SMR"),
    level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  }),
  z.object({
    action: z.literal("stale"),
    stale: z.boolean(),
  }),
  z.object({
    action: z.literal("reset"),
  }),
]);

export async function POST(request: Request) {
  // Simulation is a development tool: it needs a development build AND a signed-in
  // manager. DEMO_MODE alone is not enough, or a public demo instance would let any
  // visitor reset the store or raise a volcano level.
  const allowed =
    process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "1";
  if (!allowed) {
    return problemJson(404, "Tidak tersedia", "Endpoint simulasi tidak aktif.");
  }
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

  const parsed = simSchema.safeParse(body);
  if (!parsed.success) {
    return problemJson(400, "Perintah simulasi tidak valid", "Periksa parameter CLI.");
  }

  const cmd = parsed.data;
  if (cmd.action === "reset") {
    resetStore();
    return NextResponse.json({ ok: true, action: "reset" });
  }
  if (cmd.action === "stale") {
    setStoreStale(cmd.stale);
    return NextResponse.json({ ok: true, action: "stale", stale: cmd.stale });
  }
  if (cmd.action === "level") {
    const ok = simulateLevelChange(cmd.gateId, cmd.level as VolcanoLevel);
    if (!ok) {
      return problemJson(404, "Gerbang tidak ditemukan", `Gerbang ${cmd.gateId} tidak ditemukan.`);
    }
    return NextResponse.json({ ok: true, action: "level", gateId: cmd.gateId, level: cmd.level });
  }

  const alert = simulateRecoChange(cmd.gateId, cmd.radiusKm);
  if (!alert) {
    return problemJson(404, "Gerbang tidak ditemukan", `Gerbang ${cmd.gateId} tidak ditemukan.`);
  }
  return NextResponse.json({ ok: true, action: "reco", alert });

/**
 * Endpoint simulasi hanya milik store in-memory lama. Dengan backend,
 * simulasi dilakukan lewat seed/fixture backend, bukan endpoint ini.
 */
export async function POST() {
  return problemJson(
    404,
    "Tidak tersedia",
    "Simulasi tidak aktif saat aplikasi memakai backend."
  );
}
