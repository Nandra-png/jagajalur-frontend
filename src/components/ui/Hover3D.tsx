import type { ReactNode } from "react";
import styles from "./Hover3D.module.css";

export interface Hover3DProps {
  intensity?: "default" | "soft";
  className?: string;
  children: ReactNode;
}

/**
 * Pure-CSS 3D hover tilt (daisyUI hover-3d pattern without Tailwind).
 * ONLY wrap button-free cards (Kartu Rombongan, QR box, Dampak KPIs),
 * because the 8 hover zones cover the card surface.
 */
export function Hover3D({
  intensity = "default",
  className,
  children,
}: Hover3DProps) {
  return (
    <div
      className={[
        styles.wrap,
        intensity === "soft" ? styles.soft : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
      <div aria-hidden="true" />
      <div aria-hidden="true" />
      <div aria-hidden="true" />
      <div aria-hidden="true" />
      <div aria-hidden="true" />
      <div aria-hidden="true" />
      <div aria-hidden="true" />
      <div aria-hidden="true" />
    </div>
  );
}
