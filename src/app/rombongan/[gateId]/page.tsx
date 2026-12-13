import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatTodayIso } from "@/lib/format";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getGateBoard } from "@/lib/backend/source";
import { getGateBoard as getDemoBoard } from "@/lib/store";
import { BACKEND_SESSION_COOKIE, backendFetch } from "@/lib/backend";
import { toBoard, toGateSummary, type BBoard } from "@/lib/backend-adapter";
import { TripRegistrationClient } from "./TripRegistrationClient";

export const metadata: Metadata = {
  title: "Daftarkan Rombongan",
};

async function RombonganLoader({
  params,
}: {
  params: Promise<{ gateId: string }>;
}) {
  const { gateId } = await params;

  const store = await cookies();
  if (!store.get(BACKEND_SESSION_COOKIE)) {
    redirect(`/masuk?next=/rombongan/${encodeURIComponent(gateId)}`);
  }

  const board = backendEnabled() ? await getGateBoard(gateId) : getDemoBoard(gateId);
  if (!board) {
  const gateNum = Number(gateId);
  if (!Number.isInteger(gateNum) || gateNum <= 0) {
    notFound();
  }

  const result = await backendFetch(`/api/gates/${gateNum}/board`);
  if (result.status === 401) {
    redirect(`/masuk?next=/rombongan/${encodeURIComponent(gateId)}`);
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

  const todayIso = formatTodayIso();

  return (
    <TripRegistrationClient
      key={board.gate.id}
      initialBoard={board}
      todayIso={todayIso}
    />
  );
}

export default function RombonganGatePage(
  props: PageProps<"/rombongan/[gateId]">
) {
  return (
    <Suspense
      fallback={
        <AppShell authenticated>
          <Skeleton height={48} />
          <Skeleton height={360} />
        </AppShell>
      }
    >
      <RombonganLoader params={props.params} />
    </Suspense>
  );
}
