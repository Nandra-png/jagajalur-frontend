import { Suspense } from "react";
import { redirect } from "next/navigation";
import { backendEnabled, listGates } from "@/lib/backend/source";
import { listGateSummaries } from "@/lib/store";

/**
 * /papan has no gate of its own, so it forwards to one the session can actually
 * read. The hardcoded "/papan/SMR" landed on "gerbang tidak ditemukan" for every
 * account whose gate ids are numbers, which is the seeded data and the API.
 *
 * The redirect runs inside Suspense because the gate list is per-session data, and
 * this app runs with cacheComponents, which cannot prerender that.
 */
async function FirstGateRedirect() {
  const gates = backendEnabled() ? await listGates() : listGateSummaries();
  const first = gates[0];
  redirect(first ? `/papan/${first.id}` : "/masuk");
  return null;
}

export default function PapanIndexPage() {
  return (
    <Suspense fallback={null}>
      <FirstGateRedirect />
    </Suspense>
  );
}
