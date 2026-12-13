import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { adaptDelivery, type WireDelivery } from "@/lib/backend/adapt";
import { backend, backendEnabled } from "@/lib/backend/client";
import { getAlertByCode } from "@/lib/store";
import { backendFetch } from "@/lib/backend";
import type { EmergencyAlert } from "@/lib/types";
import { AckClient } from "./AckClient";

export const metadata: Metadata = {
  title: "Konfirmasi Pesan Darurat",
};

interface BackendAck {
  message: string;
  status: string;
  sent_at: string | null;
  acked_at: string | null;
}

function toAlert(kode: string, b: BackendAck): EmergencyAlert {
  const acked = b.status === "acked";
  const ackMinutes =
    acked && b.sent_at && b.acked_at
      ? Math.max(0, Math.round((Date.parse(b.acked_at) - Date.parse(b.sent_at)) / 60000))
      : null;
  return {
    id: "",
    code: kode,
    gateId: "",
    volcanoShort: "",
    headline: "Pesan darurat gerbang",
    detail: b.message,
    shortSummary: b.message.split("\n")[0] ?? "",
    isSimulated: false,
    sentAtWib: b.sent_at ? new Date(b.sent_at).toISOString() : "",
    sentAtIso: b.sent_at ?? "",
    acked,
    ackedAtWib: b.acked_at ? new Date(b.acked_at).toISOString() : null,
    ackMinutes,
    smsText: b.message,
    smsChars: b.message.length,
    smsSegments: Math.ceil(b.message.length / 160),
    targets: [],
  };
}

async function AckLoader({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const [{ kode }, user] = await Promise.all([params, getSessionUser()]);
  // Strictly read-only on GET, and public: a trekker has no account.
  const api = backendEnabled()
    ? await backend.get<WireDelivery>(`/api/ack/${encodeURIComponent(kode)}`)
    : null;
  const alert =
    api?.ok && api.data ? adaptDelivery(kode, api.data) : getAlertByCode(kode);
  // GET strictly read-only: membaca pesan, tidak pernah menandai konfirmasi.
  const result = await backendFetch(`/api/ack/${encodeURIComponent(kode)}`, {
    cookie: null,
  });
  const alert = result.ok ? toAlert(kode, result.data as BackendAck) : null;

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
