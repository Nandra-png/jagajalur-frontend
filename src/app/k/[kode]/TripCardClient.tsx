"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { AppShell } from "@/components/domain/AppShell";
import { Atribusi } from "@/components/domain/Atribusi";
import { PitaJalur } from "@/components/domain/PitaJalur";
import { StatusGunung } from "@/components/domain/StatusGunung";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Hover3D } from "@/components/ui/Hover3D";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { Toast } from "@/components/ui/Toast";
import { formatDateRangeId } from "@/lib/format";
import { readCardOffline, saveCardOffline } from "@/lib/offline-cards";
import type { CardApiResponse, TripCardPayload } from "@/lib/types";
import styles from "./TripCard.module.css";

export interface TripCardClientProps {
  code: string;
  initialData: CardApiResponse | null;
  authenticated: boolean;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

export function TripCardClient({
  code,
  initialData,
  authenticated,
}: TripCardClientProps) {
  const [card, setCard] = useState<TripCardPayload | null>(
    initialData?.card ?? null
  );
  const [newerAvailable, setNewerAvailable] = useState(
    initialData?.newer_available ?? false
  );
  const [needsRecheck, setNeedsRecheck] = useState(
    initialData?.needs_recheck ?? false
  );
  const [latestDecisionText, setLatestDecisionText] = useState<string | null>(
    initialData?.latest_decision_text ?? null
  );
  const browserOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );
  const [fetchOffline, setFetchOffline] = useState(false);
  const isOffline = !browserOnline || fetchOffline;
  const [loadingOffline, setLoadingOffline] = useState(!initialData);
  const [reloadingVersion, setReloadingVersion] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist initial server-rendered card to IndexedDB immediately
  useEffect(() => {
    if (initialData?.card) {
      void saveCardOffline(initialData.card);
    }
  }, [initialData]);

  const checkCardStatus = useCallback(
    async (refresh = false) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setFetchOffline(true);
        const cached = await readCardOffline(code);
        if (cached) {
          setCard(cached.payload);
        }
        setLoadingOffline(false);
        return;
      }

      try {
        const res = await fetch(
          `/api/cards/${encodeURIComponent(code)}${refresh ? "?refresh=1" : ""}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = (await res.json()) as CardApiResponse;
          setCard(data.card);
          setNewerAvailable(data.newer_available);
          setNeedsRecheck(data.needs_recheck);
          setLatestDecisionText(data.latest_decision_text);
          setFetchOffline(false);
          await saveCardOffline(data.card);
          if (refresh) {
            setToast("Kartu diperbarui dengan keputusan gerbang terbaru.");
          }
        }
      } catch {
        setFetchOffline(true);
        const cached = await readCardOffline(code);
        if (cached) {
          setCard(cached.payload);
        }
      } finally {
        setLoadingOffline(false);
      }
    },
    [code]
  );

  useEffect(() => {
    if (!initialData) {
      let active = true;
      void (async () => {
        if (active) {
          await checkCardStatus(false);
        }
      })();
      return () => {
        active = false;
      };
    }

    const onOnline = () => {
      void checkCardStatus(false);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [checkCardStatus, initialData]);

  async function handleLoadNewVersion() {
    setReloadingVersion(true);
    try {
      await checkCardStatus(true);
    } finally {
      setReloadingVersion(false);
    }
  }

  return (
    <AppShell
      activeGateId={card?.gateId ?? "SMR"}
      authenticated={authenticated}
    >
      <div className={styles.wrapper}>
        {loadingOffline ? (
          <Skeleton height={440} />
        ) : !card ? (
          <Card density="spacious" className={styles.emptyCard}>
            <h1>Kartu tidak ditemukan</h1>
            <p className="muted">
              Kode kartu <span className="mono">{code.toUpperCase()}</span>{" "}
              tidak ditemukan di server maupun penyimpanan offline perangkat
              ini.
            </p>
            <Link href="/kartu">Lihat kartu tersimpan</Link>
          </Card>
        ) : (
          <>
            {isOffline ? (
              <StatusBanner tone="offline" className="no-print">
                <strong className={styles.bannerTitle}>
                  MODE OFFLINE · data per {card.dataTimeWib} WIB
                </strong>
                <span className="text-small">
                  Status bisa sudah berubah. Cek ulang saat ada sinyal.
                </span>
              </StatusBanner>
            ) : null}

            {!isOffline && needsRecheck ? (
              <StatusBanner tone="changed" className="no-print">
                <strong>Rekomendasi berubah setelah kartu dibuat.</strong>
                <span className="text-small">
                  Pengelola sedang memeriksa ulang. Ikuti arahan petugas di pos.
                </span>
              </StatusBanner>
            ) : null}

            {!isOffline && !needsRecheck && newerAvailable ? (
              <StatusBanner tone="changed" className="no-print">
                <strong>Keputusan gerbang sudah diperbarui</strong>
                <span className="text-small">
                  {latestDecisionText
                    ? `Baru: ${latestDecisionText}. `
                    : ""}
                  Versi lama tetap tampil sampai Anda memuatnya.
                </span>
                <Button
                  className={styles.bannerAction}
                  loading={reloadingVersion}
                  onClick={handleLoadNewVersion}
                >
                  Muat versi baru
                </Button>
              </StatusBanner>
            ) : null}

            <Hover3D>
              <article
                className={`${styles.card} print-card`}
                aria-labelledby="kartu-keputusan"
              >
                <div className={styles.headerLine}>
                  <span>
                    {card.gateName} ·{" "}
                    <span className="mono" translate="no">
                      {card.code}
                    </span>
                  </span>
                  {card.isSimulated ? (
                    <span className={styles.simTag}>SIMULASI</span>
                  ) : null}
                </div>

                <h1 id="kartu-keputusan" className={styles.decisionTitle}>
                  {card.decisionText}
                </h1>

                {card.strip.totalKm > 0 ? (
                  <PitaJalur
                    strip={card.strip}
                    spacing="compact"
                    showNote={false}
                  />
                ) : null}

                <div className={styles.row}>
                  <span className="text-label">Status {card.volcanoName}</span>
                  <StatusGunung
                    level={card.level}
                    label={card.levelLabel}
                    marker="bar"
                  />
                </div>

                <div className={styles.row}>
                  <span className="text-label">
                    Rekomendasi · VAR {card.varNumber}
                  </span>
                  <div className={styles.recoBody} translate="no">
                    {card.recommendationLines.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                </div>

                <div className={styles.row}>
                  <span className="text-label">Rombongan</span>
                  <span className={styles.val}>
                    <span className="mono" translate="no">
                      {card.bookingCode}
                    </span>{" "}
                    · {card.size} orang (
                    {formatDateRangeId(card.startDate, card.endDate)})
                  </span>
                </div>

                <div className={styles.row}>
                  <span className="text-label">Kontak darurat gerbang</span>
                  <span className={styles.val}>{card.emergencyContact}</span>
                </div>

                <div className={styles.row}>
                  <span className="text-label">
                    Data per {card.dataTimeWib} WIB · sidik SHA-256
                  </span>
                  <span className={styles.hashText} translate="no">
                    {card.contentHash}
                  </span>
                </div>
              </article>
            </Hover3D>

            <div className={`${styles.actionsRow} no-print`}>
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer size={18} strokeWidth={2} aria-hidden="true" />
                <span>Cetak kartu</span>
              </Button>
            </div>

            <Atribusi waktu={card.dataTimeWib} align="center" />
          </>
        )}
      </div>
      <Toast message={toast} />
    </AppShell>
  );
}
