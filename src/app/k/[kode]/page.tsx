import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { getSessionUser } from "@/lib/session";
import { getKartuApiByCode } from "@/lib/store";
import { KartuRouteClient } from "./KartuRouteClient";

export const metadata: Metadata = {
  title: "Kartu Rombongan",
};

async function KartuLoader({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const [{ kode }, user] = await Promise.all([params, getSessionUser()]);
  const initialCard = getKartuApiByCode(kode, false);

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
