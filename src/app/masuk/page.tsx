import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, listGates } from "@/lib/backend/source";
import { listGateSummaries } from "@/lib/store";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Masuk Pengelola Gerbang",
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const [params, user] = await Promise.all([searchParams, getSessionUser()]);
  const gates = backendEnabled() ? await listGates() : listGateSummaries();
  const pendingCount = gates.filter((g) => g.perlu_diperiksa).length;
  const nextRaw = Array.isArray(params.next) ? params.next[0] : params.next;

  return (
    <AppShell authenticated={Boolean(user)} hideNavigation={!user}>
      <LoginForm
        gateCount={gates.length}
        pendingCount={pendingCount}
        nextPath={nextRaw ?? "/papan/SMR"}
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
