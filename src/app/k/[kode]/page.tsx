import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { getCardByCode } from "@/lib/store";
import { TripCardClient } from "./TripCardClient";

export const metadata: Metadata = {
  title: "Kartu Rombongan",
};

async function TripCardLoader({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const [{ kode }, user] = await Promise.all([params, getSessionUser()]);
  const data = getCardByCode(kode, false);

  return (
    <TripCardClient
      code={kode}
      initialData={data}
      authenticated={Boolean(user)}
    />
  );
}

export default function KartuKodePage(props: PageProps<"/k/[kode]">) {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div style={{ maxWidth: 460, width: "100%", margin: "0 auto" }}>
            <Skeleton height={440} />
          </div>
        </AppShell>
      }
    >
      <TripCardLoader params={props.params} />
    </Suspense>
  );
}
