import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { getAlertByCode } from "@/lib/store";
import { AckClient } from "./AckClient";

export const metadata: Metadata = {
  title: "Konfirmasi Pesan Darurat",
};

async function AckLoader({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const [{ kode }, user] = await Promise.all([params, getSessionUser()]);
  // Strictly read-only on GET
  const alert = getAlertByCode(kode);

  return (
    <AckClient
      code={kode}
      initialAlert={alert}
      authenticated={Boolean(user)}
    />
  );
}

export default function AckKodePage(props: PageProps<"/a/[kode]">) {
  return (
    <Suspense
      fallback={
        <AppShell>
          <Skeleton height={300} />
        </AppShell>
      }
    >
      <AckLoader params={props.params} />
    </Suspense>
  );
}
