"use client";

import { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/domain/AppShell";
import { Atribusi } from "@/components/domain/Atribusi";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusBanner } from "@/components/ui/StatusBanner";
import type { EmergencyAlert } from "@/lib/types";
import styles from "./Ack.module.css";

export function AckClient({
  code,
  initialAlert,
  authenticated,
}: {
  code: string;
  initialAlert: EmergencyAlert | null;
  authenticated: boolean;
}) {
  const [alert, setAlert] = useState<EmergencyAlert | null>(initialAlert);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleAck() {
    if (!alert || alert.acked) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`/api/ack/${encodeURIComponent(alert.code)}`, {
        method: "POST",
      });
      if (!res.ok) {
        setError("Gagal mencatat konfirmasi. Coba tekan kembali.");
        return;
      }
      const data = (await res.json()) as { alert: EmergencyAlert };
      setAlert(data.alert);
    } catch {
      setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const ackMinsText =
    alert?.ackMinutes !== null && alert?.ackMinutes !== undefined
      ? alert.ackMinutes < 1
        ? "kurang dari 1 menit"
        : `${alert.ackMinutes} menit`
      : "";

  return (
    <AppShell
      activeGateId={alert?.gateId ?? "SMR"}
      activeAlert={alert && !alert.acked ? alert : null}
      authenticated={authenticated}
    >
      {!alert ? (
        <Card density="spacious" className={styles.emptyCard}>
          <h1>Pesan darurat tidak ditemukan</h1>
          <p className="muted">
            Kode konfirmasi <span className="mono">{code.toUpperCase()}</span>{" "}
            tidak terdaftar atau tidak memiliki pesan darurat aktif.
          </p>
          <Link href="/papan/SMR" className={styles.boardLink}>
            Kembali ke papan
          </Link>
        </Card>
      ) : (
        <>
          <div className={styles.twoCol}>
            <Card density="spacious" className={styles.stack}>
              <span className={styles.simTag}>
                {alert.isSimulated ? "SIMULASI · " : ""}
                {alert.code}
              </span>

              <h1>{alert.headline}</h1>
              <p>{alert.detail}</p>

              {!alert.acked ? (
                <>
                  {error ? (
                    <StatusBanner tone="conflict" role="alert">
                      <span>{error}</span>
                    </StatusBanner>
                  ) : null}

                  <Button
                    width="full"
                    loading={submitting}
                    onClick={handleAck}
                  >
                    Sudah saya baca
                  </Button>

                  <p className="text-small muted">
                    Membuka halaman ini belum dihitung. Konfirmasi tercatat saat
                    tombol ditekan. Tanpa konfirmasi 10 menit, pesan diulang ke
                    semua kontak pengelola.
                  </p>
                </>
              ) : (
                <>
                  <StatusBanner tone="ok">
                    <span>
                      <strong>Dikonfirmasi {alert.ackedAtWib} WIB</strong>,{" "}
                      {ackMinsText} setelah dikirim.
                    </span>
                  </StatusBanner>

                  <Link
                    href={`/papan/${alert.gateId}`}
                    className={styles.boardLink}
                  >
                    Putuskan ulang di papan
                  </Link>
                </>
              )}
            </Card>

            <Card className={styles.stack}>
              <h2>SMS ke ketua rombongan</h2>
              <div className={styles.smsBubble} translate="no">
                {alert.smsText}
              </div>
              <p className="text-small muted">
                {alert.smsChars} karakter · {alert.smsSegments} segmen. Hanya ke
                ketua yang memberi nomor dan setuju.
              </p>

              <div className={styles.targets}>
                {alert.targets.map((target, idx) => (
                  <div key={idx} className={styles.targetRow}>
                    <span className="mono" translate="no">
                      {target.label}
                    </span>
                    <span>{target.statusText}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Atribusi waktu={alert.sentAtWib} />
        </>
      )}
    </AppShell>
  );
}
