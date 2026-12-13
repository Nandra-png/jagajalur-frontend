import { AlertTriangle, Info } from "lucide-react";
import { formatKm } from "@/lib/format";
import type { StripComputation } from "@/lib/types";
import styles from "./PitaJalur.module.css";

export interface PitaJalurProps {
  strip: StripComputation;
  showNote?: boolean;
  spacing?: "default" | "compact";
  compactLegend?: boolean;
  stackedTicks?: boolean;
}

export function PitaJalur({
  strip,
  showNote = true,
  spacing = "default",
  compactLegend = false,
  stackedTicks = false,
}: PitaJalurProps) {
  const hasOpen = strip.openKm !== null;
  const hasZone = strip.zoneStartKm !== null && strip.zoneEndKm !== null;
  const visibleTicks = strip.ticks.filter((t) => t.showLabel !== false);
  const hasSecondRow =
    Boolean(strip.hasSecondRow) || visibleTicks.some((t) => t.row === 1);

  return (
    <div
      className={[styles.root, spacing === "compact" ? styles.compact : ""]
        .filter(Boolean)
        .join(" ")}
    >
      <div role="img" aria-label={strip.ariaLabel}>
        <div className={styles.track}>
          <span className={styles.trailBase} />
          {hasOpen ? (
            <>
              <span
                className={styles.segOpen}
                style={{ width: `${strip.openPct}%` }}
              />
              <span
                className={styles.openEnd}
                style={{ left: `${strip.openPct}%` }}
                title="Batas dibuka"
              />
            </>
          ) : null}
          {hasZone ? (
            <span
              className={styles.segZone}
              style={{
                left: `${strip.zoneLeftPct}%`,
                width: `${strip.zoneWidthPct}%`,
              }}
            />
          ) : null}
          {strip.ticks.map((tick) => (
            <span
              key={tick.id}
              className={[
                styles.poiDot,
                tick.isSmallDot ? styles.poiDotSmall : "",
                tick.position === "first" ? styles.poiDotFirst : "",
                tick.position === "last" ? styles.poiDotLast : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{ left: `${tick.leftPct}%` }}
            />
          ))}
        </div>

        <div
          className={[
            styles.axis,
            hasSecondRow ? styles.axisTwoRows : "",
            stackedTicks ? styles.axisStacked : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {visibleTicks.map((tick) => (
            <span
              key={tick.id}
              className={[
                styles.tick,
                tick.row === 1 ? styles.tickRow2 : "",
                tick.position === "first" ? styles.tickFirst : "",
                tick.position === "last" ? styles.tickLast : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{ left: `${tick.labelLeftPct ?? tick.leftPct}%` }}
            >
              {tick.name}{" "}
              <span className={styles.tickKm}>{formatKm(tick.km)}</span>
            </span>
          ))}
        </div>

        <div
          className={[
            styles.legend,
            compactLegend ? styles.legendCompact : "",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-hidden="true"
        >
          <span className={styles.legendItem}>
            <i className={styles.swatchOpen} />
            Dibuka
          </span>
          <span className={styles.legendItem}>
            <i className={styles.swatchZone} />
            Zona rekomendasi
          </span>
          <span className={styles.legendItem}>
            <i className={styles.swatchEnd} />
            Batas dibuka
          </span>
          {!compactLegend ? (
            <span className={styles.scaleHint}>km dari gerbang</span>
          ) : null}
        </div>
      </div>

      {showNote ? (
        <p
          className={[styles.note, strip.hasOverlap ? styles.noteOverlap : ""]
            .filter(Boolean)
            .join(" ")}
        >
          {strip.hasOverlap ? (
            <AlertTriangle
              size={16}
              strokeWidth={2}
              className={styles.noteIcon}
              aria-hidden="true"
            />
          ) : (
            <Info
              size={16}
              strokeWidth={2}
              className={styles.noteIcon}
              aria-hidden="true"
            />
          )}
          <span>{strip.note}</span>
        </p>
      ) : null}
    </div>
  );
}
