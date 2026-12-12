"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import styles from "./Hover3D.module.css";

export interface Hover3DProps {
  intensity?: "default" | "soft";
  touchInteractive?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * 3D tilt card wrapper:
 * - Desktop (hover: hover): pure CSS 3x3 hover zones (daisyUI hover-3d pattern).
 * - Mobile / touch (when touchInteractive is true): smooth pointer-driven tilt & sheen
 *   writing directly to CSS variables on the ref (zero re-renders, pan-y scroll preserved).
 * ONLY wrap button-free cards (Kartu Rombongan, QR box, Dampak KPIs).
 */
export function Hover3D({
  intensity = "default",
  touchInteractive = false,
  className,
  children,
}: Hover3DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);

  function applyTilt(e: PointerEvent<HTMLDivElement>) {
    if (!touchInteractive || e.pointerType === "mouse") return;
    const el = wrapRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    // Map touch coordinates to ±8deg tilt and sheen position
    const rx = (0.5 - py) * 16;
    const ry = (px - 0.5) * 16;
    const sx = Math.round(8 + px * 84);
    const sy = Math.round(8 + py * 84);

    el.setAttribute("data-touch-active", "true");
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    el.style.setProperty("--jj-sx", `${sx}%`);
    el.style.setProperty("--jj-sy", `${sy}%`);
    el.style.setProperty("--jj-so", "1");
    el.style.setProperty("--sc", "1.015");
  }

  function resetTilt() {
    if (!touchInteractive) return;
    const el = wrapRef.current;
    if (!el) return;
    el.removeAttribute("data-touch-active");
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
    el.style.removeProperty("--jj-sx");
    el.style.removeProperty("--jj-sy");
    el.style.removeProperty("--jj-so");
    el.style.removeProperty("--sc");
  }

  return (
    <div
      ref={wrapRef}
      className={[
        styles.wrap,
        intensity === "soft" ? styles.soft : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      onPointerDown={applyTilt}
      onPointerMove={(e) => {
        if (e.buttons > 0 || e.pointerType === "touch") {
          applyTilt(e);
        }
      }}
      onPointerUp={resetTilt}
      onPointerCancel={resetTilt}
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
