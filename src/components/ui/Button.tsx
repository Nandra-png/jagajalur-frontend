"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "mini" | "banner";

export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  variant?: ButtonVariant;
  width?: "auto" | "full";
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = "primary",
  width = "auto",
  loading = false,
  disabled,
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    styles.button,
    styles[variant],
    width === "full" ? styles.full : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Loader2
          size={18}
          strokeWidth={2}
          className={styles.spinner}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </button>
  );
}
