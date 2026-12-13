import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getCardByCode } from "@/lib/backend/source";
import { getCardByCode as getDemoCard } from "@/lib/store";
import { SavedCardsClient, type SampleCardItem } from "./SavedCardsClient";

export const metadata: Metadata = {
  title: "Kartu Rombongan",
};

const SAMPLE_CODES = ["K7Q2MX9RTA", "P4N8WD2LHC", "R9C3TV6QZE"];

async function SavedCardsLoader() {
  const user = await getSessionUser();
  const useBackend = backendEnabled();
  const sampleCards: SampleCardItem[] = (
    await Promise.all(
      SAMPLE_CODES.map((code) =>
        useBackend ? getCardByCode(code) : Promise.resolve(getDemoCard(code))
      )
    )
  )
    .filter((res): res is NonNullable<typeof res> => Boolean(res))
    .map((res) => ({
      code: res.card.code,
      bookingCode: res.card.bookingCode,
      gateName: res.card.gateName,
      volcanoName: res.card.volcanoName,
      decisionText: res.card.decisionText,
    }));

  return (
    <SavedCardsClient
      sampleCards={sampleCards}
      authenticated={Boolean(user)}
    />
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
