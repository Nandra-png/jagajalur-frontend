import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatTodayIso } from "@/lib/format";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getGateBoard } from "@/lib/backend/source";
import { getGateBoard as getDemoBoard } from "@/lib/store";
import { TripRegistrationClient } from "./TripRegistrationClient";

export const metadata: Metadata = {
  title: "Daftarkan Rombongan",
};

async function RombonganLoader({
  params,
}: {
  params: Promise<{ gateId: string }>;
}) {
  const [{ gateId }, user] = await Promise.all([params, getSessionUser()]);

  if (!user) {
    redirect(`/masuk?next=/rombongan/${encodeURIComponent(gateId)}`);
  }

  const board = backendEnabled() ? await getGateBoard(gateId) : getDemoBoard(gateId);
  if (!board) {
    notFound();
  }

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
