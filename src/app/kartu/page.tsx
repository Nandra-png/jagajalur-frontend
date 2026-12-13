import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { SavedCardsClient } from "./SavedCardsClient";

export const metadata: Metadata = {
  title: "Kartu Rombongan",
};

async function SavedCardsLoader() {
  const user = await getSessionUser();

  // Kartu contoh lama berasal dari store in-memory; dengan backend, kartu
  // diambil dari kode aslinya lewat /k/[kode] atau penyimpanan offline (IndexedDB).
  return (
    <SavedCardsClient sampleCards={[]} authenticated={Boolean(user)} />
  );
}

export default function KartuIndexPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div style={{ maxWidth: 640, width: "100%", margin: "0 auto" }}>
            <Skeleton height={240} />
          </div>
        </AppShell>
      }
    >
      <SavedCardsLoader />
    </Suspense>
  );
}
