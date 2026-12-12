import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import styles from "./StatusBanner.module.css";

export type BannerTone = "need" | "ok" | "conflict" | "offline" | "changed";

export interface StatusBannerProps {
  tone: BannerTone;
  role?: "status" | "alert";
  className?: string;
  children: ReactNode;
}

export function StatusBanner({
  tone,
  role = tone === "conflict" ? "alert" : "status",
  className,
  children,
}: StatusBannerProps) {
  const Icon =
    tone === "ok"
      ? CheckCircle2
      : tone === "offline"
        ? WifiOff
        : tone === "changed"
          ? RefreshCw
          : AlertTriangle;

  return (
    <div
      className={[styles.banner, styles[tone], className ?? ""]
        .filter(Boolean)
        .join(" ")}
      role={role}
    >
      <Icon
        size={18}
        strokeWidth={2}
        className={styles.icon}
        aria-hidden="true"
      />
      <div className={styles.body}>{children}</div>
    </div>
  );
}
