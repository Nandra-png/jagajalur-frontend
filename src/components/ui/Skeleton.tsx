import styles from "./Skeleton.module.css";

export function Skeleton({
  height,
  width = "100%",
  className,
}: {
  height: number;
  width?: string;
  className?: string;
}) {
  return (
    <div
      className={[styles.skeleton, className ?? ""].filter(Boolean).join(" ")}
      style={{ height: `${height}px`, width }}
      aria-hidden="true"
    />
  );
}
