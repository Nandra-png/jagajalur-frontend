import type { ComponentPropsWithoutRef, ReactNode } from "react";
import styles from "./Card.module.css";

export type CardTone = "surface" | "white" | "accent";
export type CardDensity = "default" | "spacious";

export interface CardProps extends ComponentPropsWithoutRef<"section"> {
  tone?: CardTone;
  density?: CardDensity;
  children: ReactNode;
}

export function Card({
  tone = "surface",
  density = "default",
  className,
  children,
  ...rest
}: CardProps) {
  const classes = [
    styles.card,
    tone === "white" ? styles.elevatedWhite : "",
    tone === "accent" ? styles.accentOutline : "",
    density === "spacious" ? styles.spacious : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={classes} {...rest}>
      {children}
    </section>
  );
}

export function CardHeader({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={[styles.header, className ?? ""].filter(Boolean).join(" ")}>
      {children}
    </div>
  );
}
