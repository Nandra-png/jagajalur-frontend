import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getKartuDataByCode } from "@/lib/backend/source";
import { getKartuApiByCode } from "@/lib/store";
import { KartuRouteClient } from "./KartuRouteClient";
import { backendFetch } from "@/lib/backend";
import { toKartuData, type BCard, toBoard, type BBoard } from "@/lib/backend-adapter";
import { KartuRouteClient, type ApiCard } from "./KartuRouteClient";

export const metadata: Metadata = {
  title: "Kartu Rombongan",
};

async function KartuLoader({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const [{ kode }, user] = await Promise.all([params, getSessionUser()]);
  // Both branches return the same shape: KartuData plus the "newer available" flag.
  const initialCard = backendEnabled()
    ? await getKartuDataByCode(kode)
    : getKartuApiByCode(kode, false);

  // Kartu publik: tanpa sesi. Dibaca dari backend (bukan store in-memory).
  const result = await backendFetch(`/api/cards/${encodeURIComponent(kode)}`, {
    cookie: null,
  });

  let initialCard: ApiCard | null = null;
  if (result.ok) {
    const b = result.data as BCard;
    // Papan gerbang terbaru untuk panjang jalur, zona, pos, dan batas buka.
    let board = null;
    const card = b.card as Record<string, unknown>;
    const gateName = String(card.gerbang ?? "");
    if (gateName) {
      for (const id of [1, 2, 3]) {
        const r = await backendFetch(`/api/gates/${id}/board`);
        if (!r.ok) continue;
        const bb = r.data as BBoard;
        if (bb.gate.name === gateName) {
          board = toBoard(bb, []);
          break;
        }
      }
    }
    initialCard = {
      ...toKartuData(kode, b, board),
      level: toKartuData(kode, b, board).level as ApiCard["level"],
      newer_available: b.newer_available,
      needs_check: false,
    };
  }

  return (
    <KartuRouteClient
      kode={kode}
      initialCard={initialCard}
      authenticated={Boolean(user)}
    />
  );
}

export default function KartuKodePage(props: PageProps<"/k/[kode]">) {
  return (
    <Suspense
      fallback={
        <AppShell surface="kartu">
          <div style={{ maxWidth: 340, margin: "0 auto", color: "#E6F0EE" }}>
            Memuat kartu…
          </div>
        </AppShell>
      }
    >
      <KartuLoader params={props.params} />
    </Suspense>
  );
}
