import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/domain/AppShell";
import { Atribusi } from "@/components/domain/Atribusi";
import { Card } from "@/components/ui/Card";
import { Hover3D } from "@/components/ui/Hover3D";
import { Skeleton } from "@/components/ui/Skeleton";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getImpactSummary } from "@/lib/backend/source";
import { getActiveUnackedAlert, getImpactSummary as getDemoImpact } from "@/lib/store";
import { backendFetch } from "@/lib/backend";
import { toImpact } from "@/lib/backend-adapter";
import styles from "./Dampak.module.css";

export const metadata: Metadata = {
  title: "Dampak Hari Ini",
};

async function DampakLoader() {
  const user = await getSessionUser();
  const impact = backendEnabled() ? await getImpactSummary() : getDemoImpact();
  const activeAlert =
    user && !backendEnabled() ? getActiveUnackedAlert() : null;
  const result = await backendFetch("/api/impact");
  const impact = toImpact(
    result.ok
      ? (result.data as Parameters<typeof toImpact>[0])
      : { gates: [] }
  );

  return (
    <AppShell authenticated={Boolean(user)} activeAlert={null}>
      <div className={styles.header}>
        <h1>Dampak hari ini</h1>
        <p className="muted">
          Dihitung dari jejak keputusan dan kabar. Tanpa data pribadi.
        </p>
      </div>

      <section className={styles.kpis} aria-label="Ringkasan angka dampak">
        <Hover3D intensity="soft" touchInteractive>
          <div className={styles.kpiCard}>
            <span className={styles.kpiNum}>
              {impact.kpis.gatesChecked}/{impact.kpis.gatesTotal}
            </span>
            <span className={styles.kpiDesc}>
              gerbang diputuskan terhadap rekomendasi terbaru
            </span>
          </div>
        </Hover3D>

        <Hover3D intensity="soft" touchInteractive>
          <div className={styles.kpiCard}>
            <span className={styles.kpiNum}>
              {impact.kpis.activeTripsSms}/{impact.kpis.activeTripsTotal}
            </span>
            <span className={styles.kpiDesc}>
              rombongan aktif bisa dikabari lewat SMS
            </span>
          </div>
        </Hover3D>

        <Hover3D intensity="soft" touchInteractive>
          <div className={styles.kpiCard}>
            <span className={styles.kpiNum}>{impact.kpis.ackMinutesLabel}</span>
            <span className={styles.kpiDesc}>
              sampai pengelola konfirmasi pesan darurat
            </span>
          </div>
        </Hover3D>
      </section>

      <div className={styles.twoCol}>
        <Card>
          <h2 className={styles.cardTitle}>Jejak keputusan dan kabar</h2>
          {impact.logs.length === 0 ? (
            <p className="text-small muted">Belum ada catatan hari ini.</p>
          ) : (
            <div className={styles.logList}>
              {impact.logs.map((entry) => (
                <div key={entry.id}>
                  <span>{entry.timeWib}</span>
                  <span>{entry.message}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className={styles.cardTitle}>Per gerbang</h2>
          <div className={styles.gateList}>
            {impact.gateRows.map((row) => (
              <div key={row.id}>
                <span>
                  <span className={styles.gateName}>{row.volcanoName}</span>
                  <br />
                  <span className="text-small muted">
                    {row.decisionSummary}
                  </span>
                </span>
                <span className={styles.gateActive}>
                  {row.activeTripCount} rombongan aktif
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Atribusi waktu={impact.dataTimeWib} isStale={impact.is_stale} />
    </AppShell>
  );
}

export default function DampakPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <Skeleton height={64} />
          <Skeleton height={120} />
          <Skeleton height={280} />
        </AppShell>
      }
    >
      <DampakLoader />
    </Suspense>
  );
}
