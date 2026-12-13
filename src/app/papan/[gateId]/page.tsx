import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getGateBoard } from "@/lib/backend/source";
import { getGateBoard as getDemoBoard } from "@/lib/store";
import { GateBoardClient } from "./GateBoardClient";

export const metadata: Metadata = {
  title: "Papan Keputusan Gerbang",
};

async function GateBoardLoader({
  params,
}: {
  params: Promise<{ gateId: string }>;
}) {
  const [{ gateId }, user] = await Promise.all([params, getSessionUser()]);

  if (!user) {
    redirect(`/masuk?next=/papan/${encodeURIComponent(gateId)}`);
  }

  const board = backendEnabled() ? await getGateBoard(gateId) : getDemoBoard(gateId);
  if (!board) {
    notFound();
  }

  return (
    <GateBoardClient
      key={board.gate.id}
      initialBoard={board}
      userRole={user.role}
    />
  );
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
