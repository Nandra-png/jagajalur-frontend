"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type RefObject,
} from "react";
import {
  AlertTriangle,
  Check,
  FileCode2,
  Loader2,
  MapPin,
  Mountain,
  Route,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatKm } from "@/lib/format";
import {
  MAX_GPX_BYTES,
  parseAndCheckGpx,
  translateServerGpxError,
  type GpxCheckSuccess,
} from "@/lib/gpx-cek";
import type { GateBoardResponse, LngLat } from "@/lib/types";
import styles from "./UnggahGpxDialog.module.css";

interface UnggahGpxDialogProps {
  open: boolean;
  board: GateBoardResponse;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

type Step = 1 | 2 | 3;

interface UploadSuccessInfo {
  trail: { id: string; length_km: number; points: number; pois: number };
  decision_invalidated: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatVolcanoGateSub(volcanoName: string, gateShort: string): string {
  const gunung = volcanoName.startsWith("G.") ? volcanoName : `G. ${volcanoName}`;
  return `${gunung} · ${gateShort}`;
}

function buildSvgPreview(points: LngLat[], pois: GpxCheckSuccess["namedPois"]) {
  const w = 320;
  const h = 190;
  const pad = 20;
  const all: LngLat[] = [...points, ...pois.map((p) => p.coords)];
  const lngs = all.map((p) => p[0]);
  const lats = all.map((p) => p[1]);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const spanLng = Math.max(0.002, maxLng - minLng);
  const spanLat = Math.max(0.002, maxLat - minLat);
  const drawW = w - pad * 2;
  const drawH = h - pad * 2;
  const scale = Math.min(drawW / spanLng, drawH / spanLat);
  const offsetX = pad + (drawW - spanLng * scale) / 2;
  const offsetY = pad + (drawH - spanLat * scale) / 2;

  const proj = ([lng, lat]: LngLat): [number, number] => [
    Number((offsetX + (lng - minLng) * scale).toFixed(1)),
    Number((h - (offsetY + (lat - minLat) * scale)).toFixed(1)),
  ];

  const pathD = points
    .map((pt, i) => {
      const [x, y] = proj(pt);
      return `${i === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");

  const startPt = proj(points[0]);
  const endPt = proj(points[points.length - 1]);
  const poiPts = pois.map((p) => ({
    id: p.id,
    name: p.name,
    pos: proj(p.coords),
  }));

  return { pathD, startPt, endPt, poiPts };
}

export function UnggahGpxDialog({
  open,
  board,
  returnFocusRef,
  onClose,
  onSuccess,
}: UnggahGpxDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  const [step, setStep] = useState<Step>(1);
  const [dragging, setDragging] = useState(false);
  const [readingFile, setReadingFile] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileBytes, setFileBytes] = useState(0);
  const [rawGpx, setRawGpx] = useState("");
  const [checkResult, setCheckResult] = useState<GpxCheckSuccess | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [doneInfo, setDoneInfo] = useState<UploadSuccessInfo | null>(null);

  function resetState() {
    setStep(1);
    setDragging(false);
    setReadingFile(null);
    setFileName("");
    setFileBytes(0);
    setRawGpx("");
    setCheckResult(null);
    setErrorMsg(null);
    setSubmitting(false);
    setDoneInfo(null);
  }

  function handleClose() {
    if (submitting) return;
    resetState();
    onClose();
  }

  // Focus management + Escape key + focus trap
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const timer = setTimeout(() => {
        const root = dialogRef.current;
        if (!root) return;
        const focusable = root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        focusable[0]?.focus();
      }, 10);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          if (!submitting) {
            resetState();
            onClose();
          }
          return;
        }
        if (e.key !== "Tab") return;
        const root = dialogRef.current;
        if (!root) return;
        const focusable = Array.from(
          root.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !root.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !root.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      };

      document.addEventListener("keydown", handleKeyDown);
      return () => {
        clearTimeout(timer);
        document.removeEventListener("keydown", handleKeyDown);
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef.current?.focus();
    }
  }, [open, onClose, returnFocusRef, submitting]);

  async function processFile(file: File) {
    setFileName(file.name);
    setFileBytes(file.size);
    setErrorMsg(null);
    setCheckResult(null);

    if (file.size > MAX_GPX_BYTES) {
      setStep(2);
      setErrorMsg("Ukuran berkas melebihi batas 1 MB.");
      return;
    }

    setReadingFile(file.name);
    try {
      const text = await file.text();
      setRawGpx(text);
      const checked = parseAndCheckGpx(text, board.gate.summit, file.size);
      setStep(2);
      if (!checked.ok) {
        setErrorMsg(checked.reason);
      } else {
        setCheckResult(checked);
      }
    } catch {
      setStep(2);
      setErrorMsg("Berkas tidak bisa dibaca dari perangkat.");
    } finally {
      setReadingFile(null);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void processFile(file);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  async function handleUpload() {
    if (!rawGpx || !checkResult) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/gates/${board.gate.id}/trails`, {
        method: "POST",
        headers: {
          "Content-Type": "application/gpx+xml",
          "X-File-Name": encodeURIComponent(fileName),
        },
        body: rawGpx,
        credentials: "same-origin",
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          detail?: string;
        } | null;
        setStep(2);
        setErrorMsg(translateServerGpxError(res.status, body?.detail));
        return;
      }

      const payload = (await res.json()) as UploadSuccessInfo;
      setDoneInfo(payload);
      setStep(3);
      await onSuccess();
    } catch {
      setStep(2);
      setErrorMsg("Tidak tersambung ke server.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleFinish() {
    const scrollToDecision = Boolean(doneInfo?.decision_invalidated);
    resetState();
    onClose();
    if (scrollToDecision) {
      setTimeout(() => {
        const target =
          document.getElementById("h-dec") ??
          document.getElementById("heading-keputusan");
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  }

  const preview = useMemo(() => {
    if (!checkResult) return null;
    return buildSvgPreview(checkResult.points, checkResult.namedPois);
  }, [checkResult]);

  if (!open) return null;

  const hasExistingDecision = Boolean(board.decision);
  const deltaKm =
    checkResult && board.gate.hasTrail
      ? checkResult.totalKm - board.gate.totalKm
      : null;

  let deltaLabel = "";
  if (deltaKm !== null) {
    if (Math.abs(deltaKm) < 0.01) {
      deltaLabel = "sama dengan jalur sekarang";
    } else if (deltaKm > 0) {
      deltaLabel = `+${formatKm(deltaKm)} km dari jalur sekarang`;
    } else {
      deltaLabel = `−${formatKm(Math.abs(deltaKm))} km dari jalur sekarang`;
    }
  }

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unggah-gpx-title"
      >
        <div className={styles.grabHandle} aria-hidden="true" />

        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <span className={styles.headerIcon} aria-hidden="true">
              <Mountain size={20} strokeWidth={2.2} />
            </span>
            <div>
              <h2 id="unggah-gpx-title" className={styles.headerTitle}>
                Unggah garis jalur
              </h2>
              <p className={styles.headerSub}>
                {formatVolcanoGateSub(
                  board.gate.volcanoName,
                  board.gate.gateShort
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            aria-label="Tutup dialog"
            onClick={handleClose}
            disabled={submitting}
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className={styles.steps} aria-label="Tahapan unggah">
          {[
            { num: 1, label: "Pilih berkas" },
            { num: 2, label: "Periksa" },
            { num: 3, label: "Simpan" },
          ].map((s) => {
            const isDone = step > s.num;
            const isActive = step === s.num;
            return (
              <div
                key={s.num}
                className={[
                  styles.stepItem,
                  isActive ? styles.stepActive : "",
                  isDone ? styles.stepDone : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className={styles.stepBadge} aria-hidden="true">
                  {isDone ? <Check size={12} strokeWidth={2.6} /> : s.num}
                </span>
                <span>{s.label}</span>
              </div>
            );
          })}
        </div>

        <div className={styles.body}>
          {step === 1 ? (
            <>
              {readingFile ? (
                <div className={styles.readingBox} role="status">
                  <Loader2
                    size={28}
                    strokeWidth={2}
                    className={styles.spinner}
                    aria-hidden="true"
                  />
                  <div className={styles.dropTitle}>Membaca berkas…</div>
                  <div className={styles.dropSub}>{readingFile}</div>
                </div>
              ) : (
                <div
                  className={[
                    styles.dropzone,
                    dragging ? styles.dropzoneActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDrop}
                >
                  <input
                    type="file"
                    accept=".gpx,application/gpx+xml,application/xml,text/xml"
                    className={styles.fileInput}
                    aria-label="Pilih berkas GPX dari perangkat"
                    onChange={handleFileChange}
                  />
                  <span className={styles.dropIconCircle} aria-hidden="true">
                    <Upload size={22} strokeWidth={2} />
                  </span>
                  <span className={styles.dropTitle}>
                    {dragging
                      ? "Lepaskan untuk membaca berkas"
                      : "Seret berkas GPX ke sini"}
                  </span>
                  {!dragging ? (
                    <span className={styles.dropSub}>
                      atau{" "}
                      <span className={styles.dropLink}>
                        pilih dari perangkat
                      </span>
                    </span>
                  ) : null}
                </div>
              )}

              <div className={styles.rulesRow}>
                <span className={styles.ruleItem}>
                  <FileCode2
                    size={15}
                    strokeWidth={2}
                    className={styles.ruleIcon}
                    aria-hidden="true"
                  />
                  .gpx, maks 1 MB
                </span>
                <span className={styles.ruleItem}>
                  <Route
                    size={15}
                    strokeWidth={2}
                    className={styles.ruleIcon}
                    aria-hidden="true"
                  />
                  2–5.000 titik jejak
                </span>
                <span className={styles.ruleItem}>
                  <MapPin
                    size={15}
                    strokeWidth={2}
                    className={styles.ruleIcon}
                    aria-hidden="true"
                  />
                  ≤ 30 km dari puncak
                </span>
              </div>

              <div className={styles.currentTrailBar}>
                <span>Jalur sekarang</span>
                <span className={styles.currentTrailVal}>
                  {board.gate.hasTrail ? (
                    <>
                      {board.gate.trailFileName ? (
                        <span className="mono">{board.gate.trailFileName}</span>
                      ) : null}
                      <span>{formatKm(board.gate.totalKm)} km</span>
                    </>
                  ) : (
                    <span>Belum ada garis jalur</span>
                  )}
                </span>
              </div>
            </>
          ) : null}

          {step === 2 && errorMsg ? (
            <div className={styles.errorBox} role="alert">
              <AlertTriangle size={20} strokeWidth={2} aria-hidden="true" />
              <div>
                <div className={styles.errorTitle}>Berkas belum bisa dipakai</div>
                <div>{errorMsg}</div>
                {fileName ? (
                  <div className={styles.errorFile}>{fileName}</div>
                ) : null}
              </div>
            </div>
          ) : null}

          {step === 2 && !errorMsg && checkResult && preview ? (
            <>
              <div className={styles.fileMetaRow}>
                <FileCode2 size={15} strokeWidth={2} aria-hidden="true" />
                <span>
                  {fileName} · {formatBytes(fileBytes)}
                </span>
              </div>

              <div className={styles.previewBox}>
                <svg
                  viewBox="0 0 320 190"
                  className={styles.previewSvg}
                  role="img"
                  aria-label="Pratinjau garis jalur GPX"
                >
                  <path d={preview.pathD} className={styles.previewPath} />
                  <circle
                    cx={preview.startPt[0]}
                    cy={preview.startPt[1]}
                    r="6"
                    fill="#0F6B70"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  {preview.poiPts.map((poi) => (
                    <circle
                      key={poi.id}
                      cx={poi.pos[0]}
                      cy={poi.pos[1]}
                      r="4.5"
                      fill="#FFFFFF"
                      stroke="#1C2A33"
                      strokeWidth="2"
                    />
                  ))}
                  <polygon
                    points={`${preview.endPt[0]},${preview.endPt[1] - 7} ${
                      preview.endPt[0] - 6.5
                    },${preview.endPt[1] + 5} ${preview.endPt[0] + 6.5},${
                      preview.endPt[1] + 5
                    }`}
                    fill="#BE2E28"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>

              <div className={styles.statsGrid}>
                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Panjang</span>
                  <span className={styles.statValue}>
                    {formatKm(checkResult.totalKm)} km
                  </span>
                  {deltaLabel ? (
                    <span className={styles.statDelta}>{deltaLabel}</span>
                  ) : null}
                </div>
                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Titik jejak</span>
                  <span className={styles.statValue}>
                    {checkResult.points.length.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Titik bernama</span>
                  <span className={styles.statValue}>
                    {checkResult.namedPois.length}
                  </span>
                </div>
              </div>

              {checkResult.namedPois.length > 0 ? (
                <ul className={styles.timeline} aria-label="Daftar titik bernama">
                  {checkResult.namedPois.map((poi, idx) => {
                    const isLast = idx === checkResult.namedPois.length - 1;
                    return (
                      <li key={poi.id} className={styles.timelineItem}>
                        <span
                          className={[
                            styles.timelineDot,
                            isLast ? styles.timelineDotLast : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          aria-hidden="true"
                        />
                        <span>{poi.name}</span>
                        <span className={styles.timelineKm}>
                          km {formatKm(poi.km)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {!checkResult.hasWaypoints ||
              checkResult.sourceKind === "rte" ||
              checkResult.duplicateNames.length > 0 ? (
                <div className={styles.smallNotes}>
                  {!checkResult.hasWaypoints ? (
                    <span>
                      Tidak ada titik bernama (wpt) di dalam berkas; jalur tetap
                      bisa diunggah.
                    </span>
                  ) : null}
                  {checkResult.sourceKind === "rte" ? (
                    <span>Titik jejak dibaca dari rute (&lt;rte&gt;).</span>
                  ) : null}
                  {checkResult.duplicateNames.length > 0 ? (
                    <span>
                      Nama titik ganda ({checkResult.duplicateNames.join(", ")})
                      hanya diambil yang pertama.
                    </span>
                  ) : null}
                </div>
              ) : null}

              {hasExistingDecision ? (
                <div className={styles.warnBox} role="note">
                  <AlertTriangle
                    size={18}
                    strokeWidth={2}
                    style={{ flex: "none", marginTop: 2 }}
                    aria-hidden="true"
                  />
                  <span>
                    Keputusan {board.gate.gateShort} hari ini akan gugur. Buat
                    keputusan baru setelah unggah.
                  </span>
                </div>
              ) : null}
            </>
          ) : null}

          {step === 3 && doneInfo ? (
            <div className={styles.doneState} role="status">
              <span className={styles.doneCircle} aria-hidden="true">
                <Check size={32} strokeWidth={2.5} />
              </span>
              <h3 className={styles.doneTitle}>Garis jalur diperbarui</h3>
              <p className={styles.doneMeta}>
                {formatKm(doneInfo.trail.length_km)} km ·{" "}
                {doneInfo.trail.points.toLocaleString("id-ID")} titik ·{" "}
                {doneInfo.trail.pois} pos
              </p>
              {doneInfo.decision_invalidated ? (
                <p className={styles.doneNote}>
                  Keputusan lama gugur. Pilih keputusan baru di papan.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className={styles.footer}>
          {step === 1 ? (
            <Button variant="secondary" onClick={handleClose}>
              Batal
            </Button>
          ) : null}

          {step === 2 && errorMsg ? (
            <>
              <Button variant="secondary" onClick={handleClose}>
                Tutup
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setStep(1);
                  setErrorMsg(null);
                  setCheckResult(null);
                }}
              >
                Pilih berkas lain
              </Button>
            </>
          ) : null}

          {step === 2 && !errorMsg ? (
            <>
              <Button
                variant="secondary"
                disabled={submitting}
                onClick={() => {
                  setStep(1);
                  setErrorMsg(null);
                  setCheckResult(null);
                }}
              >
                Ganti berkas
              </Button>
              <Button
                variant="primary"
                loading={submitting}
                disabled={submitting}
                onClick={handleUpload}
              >
                {hasExistingDecision
                  ? "Unggah dan gugurkan keputusan"
                  : "Unggah jalur ini"}
              </Button>
            </>
          ) : null}

          {step === 3 ? (
            <Button variant="primary" onClick={handleFinish}>
              {doneInfo?.decision_invalidated ? "Buat keputusan baru" : "Selesai"}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
