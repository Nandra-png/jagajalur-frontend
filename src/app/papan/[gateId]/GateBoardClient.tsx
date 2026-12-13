"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  FileText,
  MessageSquare,
  Plus,
  Upload,
  User,
} from "lucide-react";
import { AppShell } from "@/components/domain/AppShell";
import { Atribusi } from "@/components/domain/Atribusi";
import { PilihGerbang } from "@/components/domain/PilihGerbang";
import { PitaJalur } from "@/components/domain/PitaJalur";
import { StatusGunung } from "@/components/domain/StatusGunung";
import { keUnit } from "@/components/peta/contoh-data";
import type { PetaData } from "@/components/peta/peta-engine";
import { jalurKm } from "@/components/peta-nyata/geo";
import type { PetaNyataData } from "@/components/peta-nyata/types";
import { UnggahGpxDialog } from "@/components/unggah-gpx/UnggahGpxDialog";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { Toast } from "@/components/ui/Toast";
import { decisionOptionLabel, formatKm } from "@/lib/format";
import { basisChanged, makeDecisionBasis, type DecisionBasis } from "@/lib/decision-basis";
import type { DecisionType, GateBoardResponse, TripRecord } from "@/lib/types";
import styles from "./GateBoard.module.css";

const PetaNyata = dynamic(() => import("@/components/peta-nyata/PetaNyata"), {
  ssr: false,
  loading: () => (
    <div className={styles.mapLoading} aria-busy="true">
      Memuat peta jalur 3D…
    </div>
  ),
});

const PetaJalurCard = dynamic(() => import("@/components/peta/PetaJalur"), {
  ssr: false,
  loading: () => (
    <div className={styles.mapLoading} aria-busy="true">
      Memuat peta jalur…
    </div>
  ),
});

function buildPetaCanvas(peta: PetaNyataData): PetaData {
  const ref = { lon: peta.summit[0], lat: peta.summit[1] };
  const [sx, sy] = keUnit(peta.summit[0], peta.summit[1], ref);
  const J = jalurKm(peta.route);

  return {
    key: peta.key,
    title: peta.title,
    subtitle: peta.subtitle,
    aria: peta.aria,
    totalKm: J.total,
    trail: peta.route.map(([lon, lat]) => keUnit(lon, lat, ref)),
    summit: { x: sx, y: sy },
    pois: peta.pois.map((poi) => {
      const [x, y] = keUnit(poi.at[0], poi.at[1], ref);
      return { id: poi.id, name: poi.name, km: poi.km, x, y };
    }),
    zone: {
      circles: peta.zone.radiusKm != null ? [peta.zone.radiusKm * 20] : [],
      sector: Boolean(peta.zone.sector),
      cutKm: peta.zone.cutKm,
    },
    open: peta.open,
  };
}

const ALL_DECISION_OPTIONS: DecisionType[] = [
  "buka_penuh",
  "buka_sampai",
  "tutup",
];

export function GateBoardClient({
  initialBoard,
  userRole = "pengelola",
}: {
  initialBoard: GateBoardResponse;
  userRole?: string;
}) {
  const router = useRouter();
  const [board, setBoard] = useState<GateBoardResponse>(initialBoard);
  const [gpxDialogOpen, setGpxDialogOpen] = useState(false);
  const uploadTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [selectedDecision, setSelectedDecision] = useState<DecisionType | "">(
    ""
  );
  const [selectedPoiId, setSelectedPoiId] = useState("");
  // Snapshot of the recommendation the manager actually read. The POST sends this,
  // not the freshly polled board, so a silent refresh cannot rebind the decision.
  const [decisionBasis, setDecisionBasis] = useState<DecisionBasis | null>(null);
  const [formErr, setFormErr] = useState("");
  const [conflictMsg, setConflictMsg] = useState("");
  const [savingDecision, setSavingDecision] = useState(false);
  const [updatingTripId, setUpdatingTripId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Guards against a stale poll landing after a newer request or a save.
  const reqIdRef = useRef(0);
  const [lastSyncFailedAt, setLastSyncFailedAt] = useState<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshBoard = useCallback(async () => {
    const myReq = ++reqIdRef.current;
    try {
      const res = await fetch(`/api/gates/${board.gate.id}/board`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.push(`/masuk?next=/papan/${board.gate.id}`);
        return;
      }
      if (res.ok) {
        const next = (await res.json()) as GateBoardResponse;
        // A poll that started before a save must not overwrite the saved state.
        if (myReq !== reqIdRef.current) return;
        setLastSyncFailedAt(null);
        // A silent refresh must not rebind a decision the manager already started.
        if (basisChanged(decisionBasis, next)) {
          setSelectedDecision("");
          setSelectedPoiId("");
          setDecisionBasis(null);
          setConflictMsg(
            "Rekomendasi atau status berubah. Periksa ulang sebelum memutuskan."
          );
        }
        setBoard(next);
      }
    } catch {
      // Network failure: keep the last board but stop claiming it is current.
      setLastSyncFailedAt(Date.now());
    }
  }, [board.gate.id, router, decisionBasis]);

  // Poll every 30 seconds, paused while a decision is being saved.
  useEffect(() => {
    if (savingDecision) return;
    const id = setInterval(() => {
      void refreshBoard();
    }, 30_000);
    return () => clearInterval(id);
  }, [refreshBoard, savingDecision]);

  async function handleSaveDecision(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormErr("");
    setConflictMsg("");

    if (!selectedDecision) {
      setFormErr("Pilih salah satu keputusan terlebih dahulu.");
      return;
    }
    if (selectedDecision === "buka_sampai" && !selectedPoiId) {
      setFormErr("Pilih titik batas yang dibuka.");
      return;
    }

    setSavingDecision(true);
    try {
      // Bind the decision to what the manager read, not to the last silent poll.
      const basis = decisionBasis ?? makeDecisionBasis(board);
      const res = await fetch(`/api/gates/${board.gate.id}/checks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zone_id: basis.zoneId,
          level_seen: basis.level,
          decision: selectedDecision,
          open_until_poi_id:
            selectedDecision === "buka_sampai" ? selectedPoiId : null,
        }),
      });

      if (res.status === 409) {
        const errBody = (await res.json().catch(() => null)) as {
          detail?: string;
        } | null;
        setConflictMsg(
          errBody?.detail ??
            "Rekomendasi atau status baru saja berubah. Papan dimuat ulang; periksa lagi."
        );
        await refreshBoard();
        return;
      }

      if (res.status === 401) {
        router.push(`/masuk?next=/papan/${board.gate.id}`);
        return;
      }

      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          detail?: string;
        } | null;
        setFormErr(errBody?.detail ?? "Gagal menyimpan keputusan.");
        return;
      }

      const data = (await res.json()) as { board: GateBoardResponse };
      setBoard(data.board);
      setSelectedDecision("");
      setSelectedPoiId("");
      setDecisionBasis(null);
      showToast("Keputusan tersimpan.");
    } catch {
      setFormErr("Gagal menghubungi server. Coba simpan kembali.");
    } finally {
      setSavingDecision(false);
    }
  }

  async function handleTripAction(trip: TripRecord) {
    const nextStatus = trip.status === "naik" ? "turun" : "naik";
    setUpdatingTripId(trip.id);
    try {
      const res = await fetch(`/api/trips/${trip.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        await refreshBoard();
        showToast(
          `${trip.bookingCode} ditandai ${
            nextStatus === "turun" ? "sudah turun" : "sedang naik"
          }.`
        );
        return;
      }

      if (res.status === 401) {
        router.push(`/masuk?next=/papan/${board.gate.id}`);
        return;
      }

      // Never leave the operator thinking the change landed when it did not.
      const errBody = (await res.json().catch(() => null)) as {
        detail?: string;
      } | null;
      showToast(
        errBody?.detail ??
          `Gagal menandai ${trip.bookingCode}. Status belum berubah.`
      );
      await refreshBoard();
    } catch {
      showToast(
        `Tidak dapat menghubungi server. Status ${trip.bookingCode} belum berubah.`
      );
    } finally {
      setUpdatingTripId(null);
    }
  }

  const hasTrail = board.gate.hasTrail;
  const decisionOptions = hasTrail
    ? ALL_DECISION_OPTIONS
    : ALL_DECISION_OPTIONS.filter((opt) => opt !== "buka_sampai");

  const midPois = board.gate.pois.filter(
    (p) => p.km > 0 && p.km < board.gate.totalKm
  );
  const activeTripCount = board.trips.filter((t) => t.status !== "turun").length;

  // Roving focus for the two radiogroups: arrows move the choice, Tab moves out.
  function moveChoice<T>(
    options: readonly T[],
    current: T,
    delta: number
  ): T | undefined {
    if (options.length === 0) return undefined;
    const idx = options.indexOf(current);
    const next = (idx + delta + options.length) % options.length;
    return options[next];
  }

  function handleDecisionKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    const delta =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (delta === 0) return;
    e.preventDefault();
    const next = moveChoice(decisionOptions, selectedDecision || decisionOptions[0], delta);
    if (!next) return;
    setSelectedDecision(next);
    setDecisionBasis(makeDecisionBasis(board));
    if (next !== "buka_sampai") setSelectedPoiId("");
    setFormErr("");
    const group = e.currentTarget.parentElement;
    const label = decisionOptionLabel(next);
    requestAnimationFrame(() => {
      group
        ?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
        .forEach((el) => {
          if (el.textContent?.trim() === label) el.focus();
        });
    });
  }

  function handlePoiKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    const delta =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (delta === 0 || midPois.length === 0) return;
    e.preventDefault();
    const ids = midPois.map((p) => p.id);
    const next = moveChoice(ids, selectedPoiId || ids[0], delta);
    if (!next) return;
    setSelectedPoiId(next);
    const group = e.currentTarget.parentElement;
    requestAnimationFrame(() => {
      group
        ?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
        .forEach((el) => {
          if (el.dataset.poiId === next) el.focus();
        });
    });
  }
  const petaCanvas = useMemo(
    () => (board.peta ? buildPetaCanvas(board.peta) : null),
    [board.peta]
  );

  const freshTime = board.staleSinceWib ?? board.dataTimeWib;

  return (
    <AppShell
      activeGateId={board.gate.id}
      activeAlert={board.activeAlert}
      authenticated
    >
      <div className={styles.topControls}>
        <PilihGerbang
          gates={board.gates}
          activeGateId={board.gate.id}
          routePrefix="/papan"
        />

        <span
          className={[styles.fresh, board.is_stale ? styles.freshStale : ""]
            .filter(Boolean)
            .join(" ")}
        >
          <i className={styles.freshDot} aria-hidden="true" />
          <span className={styles.freshLong}>
            {board.is_stale
              ? `Data belum diperbarui sejak ${freshTime} WIB`
              : board.dataSource === "contoh"
                ? "Data contoh · bukan data MAGMA"
                : `Data MAGMA per ${board.dataTimeWib} WIB`}
          </span>
          <span className={styles.freshShort}>
            {board.is_stale
              ? `Basi sejak ${freshTime} WIB`
              : board.dataSource === "contoh"
                ? "Data contoh"
                : `Data MAGMA per ${board.dataTimeWib} WIB`}
          </span>
        </span>
      </div>

      <div className={styles.board}>
        <div className={styles.col}>
          <section
            className={`${styles.answerCard} ${styles.order1}`}
            aria-labelledby="heading-jawaban"
          >
            <StatusGunung
              level={board.gate.level}
              label={board.gate.levelLabel}
              isStale={board.is_stale}
              isSimulated={board.gate.levelSimulated}
            />

            {!hasTrail ? (
              <>
                <h1
                  id="heading-jawaban"
                  className={`${styles.bigHeadline} ${styles.bigHeadlineNone}`}
                >
                  Garis jalur belum diunggah
                </h1>
                <p className={styles.answerSub}>
                  {board.trailCheck.summarySentence}
                </p>
                <Button
                  variant="secondary"
                  className={styles.uploadBtn}
                  onClick={() => setGpxDialogOpen(true)}
                >
                  Unggah garis jalur
                </Button>
              </>
            ) : board.trailCheck.hasZoneDistance &&
              board.trailCheck.cutRangeLabel ? (
              <>
                <h1 id="heading-jawaban" className={styles.bigHeadline}>
                  <em>{board.trailCheck.cutRangeLabel}</em> masuk zona
                </h1>
                <p className={styles.answerSub}>
                  {board.trailCheck.summarySentence}
                </p>
              </>
            ) : (
              <>
                <h1
                  id="heading-jawaban"
                  className={`${styles.bigHeadline} ${styles.bigHeadlineNone}`}
                >
                  Rekomendasi tanpa jarak
                </h1>
                <p className={styles.answerSub}>
                  {board.trailCheck.summarySentence}
                </p>
              </>
            )}

            {hasTrail ? <PitaJalur strip={board.strip} /> : null}

            {hasTrail && board.gate.pois.length > 5 ? (
              <details className={styles.poiDetails}>
                <summary className={styles.poiDetailsSummary}>
                  Lihat {board.gate.pois.length} titik di jalur (
                  {
                    board.gate.pois.filter((p) =>
                      board.rekomendasi.cutKm
                        ? p.km >= board.rekomendasi.cutKm[0] - 0.001
                        : board.trailCheck.poiInZoneIds.includes(p.id)
                    ).length
                  }{" "}
                  di zona)
                </summary>
                <ul className={styles.poiDetailsList}>
                  {board.gate.pois.map((poi) => {
                    const hasZoneCut = Boolean(board.rekomendasi.cutKm);
                    const inZone = hasZoneCut
                      ? poi.km >= board.rekomendasi.cutKm![0] - 0.001
                      : board.trailCheck.poiInZoneIds.includes(poi.id);
                    return (
                      <li key={poi.id} className={styles.poiDetailsItem}>
                        <span
                          className={[
                            styles.poiDetailsDot,
                            inZone
                              ? styles.poiDetailsDotZone
                              : styles.poiDetailsDotSafe,
                          ].join(" ")}
                          aria-hidden="true"
                        />
                        <span className={styles.poiDetailsName}>{poi.name}</span>
                        <span className={styles.poiDetailsMeta}>
                          <span className="mono">km {formatKm(poi.km)}</span>
                          <span
                            className={[
                              styles.poiDetailsStatus,
                              inZone ? styles.poiDetailsStatusZone : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {hasZoneCut
                              ? inZone
                                ? "di zona"
                                : "di luar zona"
                              : "tanpa zona"}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ) : null}
          </section>

          <section
            className={`${styles.card} ${styles.order2}`}
            aria-labelledby="h-map"
          >
            <div className={styles.mapHeader}>
              <h2 id="h-map">Peta zona dan jalur</h2>
              {userRole === "pengelola" ? (
                <button
                  ref={uploadTriggerRef}
                  type="button"
                  className={styles.uploadGpxBtn}
                  onClick={() => setGpxDialogOpen(true)}
                >
                  <span className={styles.uploadGpxIcon} aria-hidden="true">
                    <Upload size={16} strokeWidth={2.2} />
                  </span>
                  <span>Unggah GPX</span>
                </button>
              ) : null}
            </div>

            {hasTrail && board.peta && petaCanvas ? (
              <PetaNyata
                key={`${board.gate.id}:${board.gate.trailId}`}
                data={board.peta}
                cadangan={
                  <PetaJalurCard
                    key={`${board.gate.id}:${board.gate.trailId}`}
                    data={petaCanvas}
                  />
                }
              />
            ) : (
              <>
                <div className={styles.emptyMap}>
                  Peta tampil setelah garis jalur gerbang ini diunggah.
                </div>
                <div className={styles.emptyLegend}>
                  <span className={styles.emptyLegendItem}>
                    <i className={styles.swatchZone} aria-hidden="true" />
                    Zona dari teks rekomendasi
                  </span>
                  <span className={styles.emptyLegendItem}>
                    <i className={styles.swatchTrail} aria-hidden="true" />
                    Jalur uji, bukan jalur resmi
                  </span>
                  <span className={styles.emptyLegendItem}>
                    <i className={styles.swatchCut} aria-hidden="true" />
                    Bagian jalur di zona
                  </span>
                </div>
              </>
            )}
          </section>
        </div>

        <div className={styles.col}>
          <Card className={styles.order3} aria-labelledby="heading-rekomendasi">
            <CardHeader>
              <h2 id="heading-rekomendasi">Rekomendasi resmi</h2>
              {board.rekomendasi.isSimulated ? (
                <span className={styles.simTag}>SIMULASI</span>
              ) : null}
            </CardHeader>

            <blockquote className={styles.quote} translate="no">
              {board.rekomendasi.lines.map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </blockquote>

            <div className={styles.metaRow}>
              <span className={styles.metaItem}>
                <FileText size={15} strokeWidth={2} aria-hidden="true" />
                <span>
                  VAR{" "}
                  <span className="mono" translate="no">
                    {board.rekomendasi.varNumber}
                  </span>
                </span>
              </span>
              <span className={styles.metaItem}>
                <Clock size={15} strokeWidth={2} aria-hidden="true" />
                <span>{board.rekomendasi.dateLabel}</span>
              </span>
            </div>
          </Card>

          <Card
            id="h-dec"
            className={styles.order4}
            aria-labelledby="heading-keputusan"
          >
            <h2 id="heading-keputusan">Keputusan hari ini</h2>

            <div className={styles.stateBlock}>
              {lastSyncFailedAt ? (
                <StatusBanner tone="offline">
                  <span>
                    <strong>Gagal memperbarui.</strong> Data di layar ini bisa
                    sudah berubah; sambungkan ulang lalu muat papan.
                  </span>
                </StatusBanner>
              ) : null}
              {board.perlu_diperiksa ? (
                <StatusBanner tone="need">
                  <span>
                    <strong>Perlu diperiksa.</strong> {board.needReason}
                  </span>
                </StatusBanner>
              ) : (
                <StatusBanner tone="ok">
                  <span>
                    <strong>{board.decisionText}</strong> sejak{" "}
                    {board.decision?.checkedAt} WIB
                  </span>
                </StatusBanner>
              )}
            </div>

            {conflictMsg ? (
              <div className={styles.conflictBlock}>
                <StatusBanner tone="conflict" role="alert">
                  <span>
                    <strong>409:</strong> {conflictMsg}
                  </span>
                </StatusBanner>
              </div>
            ) : null}

            <form onSubmit={handleSaveDecision} noValidate>
              <div
                className={[
                  styles.choices,
                  decisionOptions.length === 2 ? styles.choicesTwo : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                role="radiogroup"
                aria-label="Pilih keputusan gerbang"
              >
                {decisionOptions.map((opt) => {
                  const isSelected = selectedDecision === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      tabIndex={isSelected || (!selectedDecision && opt === decisionOptions[0]) ? 0 : -1}
                      onKeyDown={handleDecisionKeyDown}
                      className={[
                        styles.choiceBtn,
                        isSelected ? styles.choiceActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => {
                        setSelectedDecision(opt);
                        setDecisionBasis(makeDecisionBasis(board));
                        if (opt !== "buka_sampai") setSelectedPoiId("");
                        setFormErr("");
                      }}
                    >
                      {decisionOptionLabel(opt)}
                    </button>
                  );
                })}
              </div>

              {selectedDecision === "buka_sampai" && hasTrail ? (
                <div
                  className={styles.pois}
                  role="radiogroup"
                  aria-label="Pilih titik batas jalur"
                >
                  {midPois.map((poi) => {
                    const isSelected = selectedPoiId === poi.id;
                    const inZone = board.trailCheck.poiInZoneIds.includes(
                      poi.id
                    );
                    const whereLabel = board.trailCheck.hasZoneDistance
                      ? inZone
                        ? " · di zona"
                        : " · di luar zona"
                      : "";

                    return (
                      <button
                        key={poi.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-poi-id={poi.id}
                        tabIndex={isSelected || (!selectedPoiId && poi.id === midPois[0]?.id) ? 0 : -1}
                        onKeyDown={handlePoiKeyDown}
                        className={[
                          styles.poiBtn,
                          isSelected ? styles.poiActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() => {
                          setSelectedPoiId(poi.id);
                          setFormErr("");
                        }}
                      >
                        <span>{poi.name}</span>
                        <small className={styles.poiMeta}>
                          km {formatKm(poi.km)}
                          {whereLabel}
                        </small>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {formErr ? (
                <p className={styles.formErr} role="alert">
                  {formErr}
                </p>
              ) : null}

              <Button
                type="submit"
                width="full"
                loading={savingDecision}
                className={styles.submitBtn}
              >
                Simpan keputusan
              </Button>

              <p className={styles.decisionFoot}>
                Terikat ke VAR{" "}
                <span className="mono" translate="no">
                  {board.rekomendasi.varNumber}
                </span>{" "}
                dan {board.gate.levelLabel}. Gugur sendiri bila salah satunya
                berubah.
              </p>
            </form>
          </Card>

          <Card className={styles.order5} aria-labelledby="heading-rombongan">
            <CardHeader>
              <h2 id="heading-rombongan">
                Rombongan{" "}
                <span className="muted" style={{ fontWeight: 500 }}>
                  {activeTripCount}
                </span>
              </h2>
              <Link
                href={`/rombongan/${board.gate.id}`}
                className={styles.regLink}
              >
                <Plus size={16} strokeWidth={2} aria-hidden="true" />
                <span>Daftarkan</span>
              </Link>
            </CardHeader>

            {board.trips.length === 0 ? (
              <p className="text-small muted">
                Belum ada rombongan lapor di gerbang ini hari ini.
              </p>
            ) : (
              <div className={styles.tripList}>
                {board.trips.map((trip) => {
                  const statusLabel =
                    trip.status === "naik"
                      ? "sedang naik"
                      : trip.status === "turun"
                        ? "sudah turun"
                        : "terdaftar";

                  return (
                    <div key={trip.id} className={styles.tripItem}>
                      <span
                        className={styles.tripAvatar}
                        aria-label={`${trip.size} orang`}
                      >
                        {trip.size}
                      </span>

                      <div className={styles.tripInfo}>
                        <Link
                          // The card code is the access token printed on the paper card,
                          // so it is not a secret from the manager: the board itself
                          // requires a session. /k/* stays public because a trekker
                          // scans the QR with no account.
                          href={`/k/${trip.cardCode}`}
                          className={styles.tripCodeLink}
                          translate="no"
                        >
                          {trip.bookingCode}
                        </Link>
                        <span className={styles.tripMeta}>
                          <span>{statusLabel}</span>
                          {trip.bisa_sms ? (
                            <span className={styles.tripTag}>
                              <MessageSquare
                                size={14}
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                              nomor tersimpan
                            </span>
                          ) : (
                            <span
                              className={`${styles.tripTag} ${styles.tripWarn}`}
                            >
                              <User
                                size={14}
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                              dijangkau petugas
                            </span>
                          )}
                        </span>
                      </div>

                      {trip.status !== "turun" ? (
                        <Button
                          variant="mini"
                          loading={updatingTripId === trip.id}
                          onClick={() => handleTripAction(trip)}
                        >
                          {trip.status === "naik"
                            ? "Tandai turun"
                            : "Tandai naik"}
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Atribusi waktu={board.dataTimeWib} isStale={board.is_stale} />
      <UnggahGpxDialog
        open={gpxDialogOpen}
        board={board}
        returnFocusRef={uploadTriggerRef}
        onClose={() => setGpxDialogOpen(false)}
        onSuccess={async () => {
          await refreshBoard();
          await fetch("/api/gates", { cache: "no-store" }).catch(() => null);
        }}
      />
      <Toast message={toast} />
    </AppShell>
  );
}
