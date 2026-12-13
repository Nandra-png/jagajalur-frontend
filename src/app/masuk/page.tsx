import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, listGates } from "@/lib/backend/source";
import { listGateSummaries } from "@/lib/store";
import { BACKEND_SESSION_COOKIE, backendFetch } from "@/lib/backend";
import type { BBoard } from "@/lib/backend-adapter";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Masuk Pengelola Gerbang",
};

const GATE_IDS = [1, 2, 3];

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const [params, user] = await Promise.all([searchParams, getSessionUser()]);
  const gates = backendEnabled() ? await listGates() : listGateSummaries();
  const pendingCount = gates.filter((g) => g.perlu_diperiksa).length;
  const params = await searchParams;
  const store = await cookies();
  const authenticated = Boolean(store.get(BACKEND_SESSION_COOKIE));

  let gateCount = 0;
  let pendingCount = 0;
  if (authenticated) {
    for (const id of GATE_IDS) {
      const r = await backendFetch(`/api/gates/${id}/board`);
      if (!r.ok) continue;
      gateCount += 1;
      if ((r.data as BBoard).perlu_diperiksa) pendingCount += 1;
    }
  }

  const nextRaw = Array.isArray(params.next) ? params.next[0] : params.next;

  return (
    <AppShell authenticated={authenticated} hideNavigation={!authenticated}>
      <LoginForm
        gateCount={gateCount}
        pendingCount={pendingCount}
        nextPath={nextRaw ?? "/papan/1"}
      />
    </AppShell>
  );
}

export default function MasukPage(props: PageProps<"/masuk">) {
  return (
    <Suspense
      fallback={
        <AppShell hideNavigation>
          <div style={{ maxWidth: 440, width: "100%", margin: "32px auto 0" }}>
            <Skeleton height={380} />
          </div>
        </AppShell>
      }
    >
      <LoginContent searchParams={props.searchParams} />
    </Suspense>
  );
}
