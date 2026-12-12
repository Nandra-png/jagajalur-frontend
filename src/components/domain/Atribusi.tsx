import styles from "./Atribusi.module.css";

export interface AtribusiProps {
  waktu: string;
  isStale?: boolean;
  align?: "left" | "center";
  className?: string;
}

export function Atribusi({
  waktu,
  isStale = false,
  align = "left",
  className,
}: AtribusiProps) {
  const timeText = isStale ? `${waktu} WIB (kedaluwarsa)` : `${waktu} WIB`;

  return (
    <p
      className={[
        styles.atribusi,
        align === "center" ? styles.centered : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      Sumber: MAGMA Indonesia, PVMBG · data per {timeText} · JagaJalur bukan
      kanal peringatan resmi PVMBG
    </p>
  );
}
