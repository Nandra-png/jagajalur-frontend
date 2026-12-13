import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getGateBoard, listGates } from "@/lib/backend/source";
import { getGateBoard as getDemoBoard, listGateSummaries } from "@/lib/store";
import { GateBoardClient } from "./[gateId]/GateBoardClient";

export const metadata: Metadata = {
  title: "Papan Keputusan Gerbang",
};

/**
 * /papan renders the session's first gate directly.
 *
 * It used to redirect to the hardcoded /papan/SMR, which is a volcano code, while
 * the seeded data and the API use numeric gate ids. Every visit after login landed
 * on "gerbang tidak ditemukan".
 *
 * It renders instead of redirecting on purpose: this app runs with cacheComponents,
 * where a redirect inside a prerendered shell reaches the browser as a client
 * instruction and never as an HTTP 307, so a plain request saw an empty page.
 */
async function FirstGateBoard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/masuk?next=/papan");
  }

  const gates = backendEnabled() ? await listGates() : listGateSummaries();
  const first = gates[0];
  if (!first) {
    notFound();
  }

  const board = backendEnabled() ? await getGateBoard(first.id) : getDemoBoard(first.id);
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

export default function PapanIndexPage() {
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
      <FirstGateBoard />
    </Suspense>
  );
}
