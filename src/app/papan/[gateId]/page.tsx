import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getGateBoard } from "@/lib/backend/source";
import { getGateBoard as getDemoBoard } from "@/lib/store";
import { BACKEND_SESSION_COOKIE, backendFetch } from "@/lib/backend";
import { toBoard, toGateSummary, type BBoard } from "@/lib/backend-adapter";
import { GateBoardClient } from "./GateBoardClient";

export const metadata: Metadata = {
  title: "Papan Keputusan Gerbang",
};

async function GateBoardLoader({
  params,
}: {
  params: Promise<{ gateId: string }>;
}) {
  const { gateId } = await params;

  const store = await cookies();
  if (!store.get(BACKEND_SESSION_COOKIE)) {
    redirect(`/masuk?next=/papan/${encodeURIComponent(gateId)}`);
  }

  const board = backendEnabled() ? await getGateBoard(gateId) : getDemoBoard(gateId);
  if (!board) {
  const gateNum = Number(gateId);
  if (!Number.isInteger(gateNum) || gateNum <= 0) {
    notFound();
  }

  const result = await backendFetch(`/api/gates/${gateNum}/board`);
  if (result.status === 401) {
    redirect(`/masuk?next=/papan/${encodeURIComponent(gateId)}`);
  }
  if (result.status === 404) {
    notFound();
  }
  if (!result.ok) {
    throw new Error("Backend gagal memuat papan gerbang.");
  }

  const b = result.data as BBoard;
  const board = toBoard(
    b,
    [
      toGateSummary({
        id: b.gate.id,
        name: b.gate.name,
        volcano_code: b.gate.volcano_code,
        level: b.gate.level,
        level_label: b.gate.level_label,
        is_stale: b.gate.is_stale,
      }),
    ]
  );

  return <GateBoardClient key={board.gate.id} initialBoard={board} />;
}

export default function PapanGatePage(props: PageProps<"/papan/[gateId]">) {
  return (
    <Suspense
      fallback={
        <AppShell authenticated>
          <Skeleton height={48} />
          <Skeleton height={240} />
          <Skeleton height={300} />
        </AppShell>
      }
    >
      <GateBoardLoader params={props.params} />
    </Suspense>
  );
}
