import { OFFICIAL_LEVEL_LABELS } from "@/lib/format";
import type { VolcanoLevel } from "@/lib/types";
import styles from "./StatusGunung.module.css";

export interface StatusGunungProps {
  level: VolcanoLevel;
  label?: string;
  isStale?: boolean;
  /** True when the level came from the dev simulation, not from MAGMA. */
  isSimulated?: boolean;
  marker?: "dot" | "bar";
  contextText?: string;
}

export function StatusGunung({
  level,
  label,
  isStale = false,
  isSimulated = false,
  marker = "dot",
  contextText,
}: StatusGunungProps) {
  const officialLabel = label ?? OFFICIAL_LEVEL_LABELS[level];
  const colorClass = isStale ? styles.stale : styles[`l${level}`];
  const shapeClass = marker === "bar" ? styles.bar : styles.dot;

  return (
    <span className={styles.wrapper}>
      <span
        className={`${shapeClass} ${colorClass}`}
        aria-hidden="true"
      />
      <span>{officialLabel}</span>
      {isStale ? (
        <span className={styles.staleBadge}>data basi</span>
      ) : null}
      {isSimulated ? (
        <span className={styles.staleBadge}>SIMULASI</span>
      ) : null}
      {contextText ? (
        <>
          <span className={styles.sep} aria-hidden="true">
            /
          </span>
          <span className={styles.context}>{contextText}</span>
        </>
      ) : null}
    </span>
  );
}
