"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { ExternalLink, Printer } from "lucide-react";
import { AppShell } from "@/components/domain/AppShell";
import { Atribusi } from "@/components/domain/Atribusi";
import { PilihGerbang } from "@/components/domain/PilihGerbang";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import { Hover3D } from "@/components/ui/Hover3D";
import { Toast } from "@/components/ui/Toast";
import { saveCard } from "@/lib/kartu-idb";
import type { GateBoardResponse, TripCardPayload } from "@/lib/types";
import type { KartuData } from "@/components/kartu/types";
import styles from "./TripRegistration.module.css";

interface FieldErrors {
  booking_code?: string;
  size?: string;
  start_date?: string;
  end_date?: string;
  phone?: string;
  consent?: string;
  form?: string;
}

export function TripRegistrationClient({
  initialBoard,
  todayIso,
}: {
  initialBoard: GateBoardResponse;
  todayIso: string;
}) {
  const router = useRouter();
  const [board, setBoard] = useState<GateBoardResponse>(initialBoard);

  const [bookingCode, setBookingCode] = useState("");
  const [size, setSize] = useState("");
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [createdCard, setCreatedCard] = useState<TripCardPayload | null>(null);
  const [qrSvg, setQrSvg] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Warn before leaving if unsaved input exists
  const isDirty = Boolean(bookingCode.trim() || size.trim() || phone.trim());
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  function clearError(field: keyof FieldErrors) {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function focusFirstError(err: FieldErrors) {
    const order: Array<[keyof FieldErrors, string]> = [
      ["booking_code", "reg-booking"],
      ["size", "reg-size"],
      ["start_date", "reg-start"],
      ["end_date", "reg-end"],
      ["phone", "reg-phone"],
      ["consent", "reg-consent"],
    ];
    for (const [key, id] of order) {
      if (err[key]) {
        document.getElementById(id)?.focus();
        break;
      }
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextErr: FieldErrors = {};

    if (bookingCode.trim().length < 2) {
      nextErr.booking_code = "Isi kode booking minimal 2 karakter.";
    }
    const parsedSize = Number.parseInt(size.trim(), 10);
    if (!/^\d+$/.test(size.trim()) || parsedSize < 1 || parsedSize > 50) {
      nextErr.size = "Isi angka 1 sampai 50.";
    }
    if (!startDate) {
      nextErr.start_date = "Pilih tanggal naik.";
    }
    if (!endDate) {
      nextErr.end_date = "Pilih tanggal turun.";
    } else if (startDate && endDate < startDate) {
      nextErr.end_date = "Tanggal turun tidak boleh sebelum tanggal naik.";
    }

    const phoneDigits = phone.replace(/\D/g, "");
    if (phone.trim() && (phoneDigits.length < 9 || phoneDigits.length > 15)) {
      nextErr.phone = "Nomor belum lengkap, contoh 0812 3456 7890.";
    }
    if (phone.trim() && !consent) {
      nextErr.consent = "Centang persetujuan, atau kosongkan nomornya.";
    }

    if (Object.keys(nextErr).length > 0) {
      setErrors(nextErr);
      focusFirstError(nextErr);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      const res = await fetch(`/api/gates/${board.gate.id}/trips`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_code: bookingCode.trim(),
          size: parsedSize,
          start_date: startDate,
          end_date: endDate,
          phone: phone.trim(),
          consent: phone.trim() ? consent : false,
        }),
      });

      if (res.status === 401) {
        router.push(`/masuk?next=/rombongan/${board.gate.id}`);
        return;
      }

      if (res.status === 409) {
        const refreshed = await fetch(`/api/gates/${board.gate.id}/board`, {
          cache: "no-store",
        });
        if (refreshed.ok) {
          setBoard((await refreshed.json()) as GateBoardResponse);
        }
        setErrors({
          form: "Rekomendasi berubah. Papan dimuat ulang; periksa lalu daftarkan ulang.",
        });
        return;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          detail?: string;
          fieldErrors?: FieldErrors;
        } | null;
        if (body?.fieldErrors) {
          setErrors(body.fieldErrors);
          focusFirstError(body.fieldErrors);
        } else {
          setErrors({
            form: body?.detail ?? "Gagal mendaftarkan rombongan.",
          });
        }
        return;
      }

      const data = (await res.json()) as {
        card: TripCardPayload;
        kartu?: KartuData;
      };
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "https://jagajalur.test";
      let svg = "";
      try {
        svg = await QRCode.toString(`${origin}/k/${data.card.code}`, {
          type: "svg",
          margin: 1,
          width: 156,
          color: { dark: "#1C2A33", light: "#FFFFFF" },
        });
      } catch {
        // A card without a QR cannot be scanned at the gate; say so instead of
        // printing an empty box.
        setErrors({
          form: `Kartu ${data.card.code} tersimpan, tetapi QR gagal dibuat. Muat ulang halaman lalu cetak ulang.`,
        });
      }
      setQrSvg(svg);
      setCreatedCard(data.card);
      if (data.kartu) {
        void saveCard(data.kartu);
      }
      setBookingCode("");
      setSize("");
      setPhone("");
      setConsent(false);
      setToast(`Kartu ${data.card.code} siap dipindai.`);
    } catch {
      setErrors({
        form: "Gagal menghubungi server. Periksa koneksi lalu coba lagi.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      activeGateId={board.gate.id}
      activeAlert={board.activeAlert}
      authenticated
    >
      <div className={`${styles.topBar} no-print`}>
        <PilihGerbang
          gates={board.gates}
          activeGateId={board.gate.id}
          routePrefix="/rombongan"
        />
      </div>

      {board.perlu_diperiksa ? (
        <Card density="spacious" className={styles.blocker}>
          <span className={styles.blockerTag}>409 · keputusan belum ada</span>
          <h1>Putuskan dulu di papan {board.gate.shortName}</h1>
          <p className="muted">
            {board.needReason} Kartu rombongan tidak boleh berisi keputusan yang
            sudah gugur.
          </p>
          <Link href={`/papan/${board.gate.id}`} className={styles.blockerLink}>
            Buka papan {board.gate.shortName}
          </Link>
        </Card>
      ) : (
        <div className={styles.twoCol}>
          <Card density="spacious" className="no-print">
            <h1>Daftarkan rombongan</h1>
            <p className={styles.subtitle}>
              Diisi petugas pos saat lapor diri di {board.gate.gateName}. Nama,
              NIK, dan alamat tidak diminta.
            </p>

            <form className={styles.form} onSubmit={handleSubmit} noValidate>
              <div className={styles.grid2}>
                <TextField
                  id="reg-booking"
                  label="Kode booking"
                  name="booking_code"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="UJI-003…"
                  value={bookingCode}
                  error={errors.booking_code}
                  onChange={(e) => {
                    setBookingCode(e.target.value);
                    clearError("booking_code");
                  }}
                />
                <TextField
                  id="reg-size"
                  label="Jumlah orang"
                  name="size"
                  type="text"
                  inputMode="numeric"
                  placeholder="1–50…"
                  value={size}
                  error={errors.size}
                  onChange={(e) => {
                    setSize(e.target.value);
                    clearError("size");
                  }}
                />
              </div>

              <div className={styles.grid2}>
                <TextField
                  id="reg-start"
                  label="Tanggal naik"
                  name="start_date"
                  type="date"
                  value={startDate}
                  error={errors.start_date}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    clearError("start_date");
                  }}
                />
                <TextField
                  id="reg-end"
                  label="Tanggal turun"
                  name="end_date"
                  type="date"
                  value={endDate}
                  error={errors.end_date}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    clearError("end_date");
                  }}
                />
              </div>

              <TextField
                id="reg-phone"
                label="Nomor ketua rombongan (opsional)"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                placeholder="0812 3456 7890…"
                hint="Hanya untuk SMS bila status atau rekomendasi berubah."
                value={phone}
                error={errors.phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearError("phone");
                  clearError("consent");
                }}
              />

              {phone.trim() ? (
                <>
                  <label className={styles.consentLabel} htmlFor="reg-consent">
                    <input
                      id="reg-consent"
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => {
                        setConsent(e.target.checked);
                        clearError("consent");
                      }}
                    />
                    <span>
                      Ketua setuju nomor disimpan terenkripsi dan hanya dipakai
                      untuk kabar perubahan selama pendakian.
                    </span>
                  </label>
                  {errors.consent ? (
                    <span className={styles.fieldErr} role="alert">
                      {errors.consent}
                    </span>
                  ) : null}
                </>
              ) : null}

              {errors.form ? (
                <p className={styles.fieldErr} role="alert">
                  {errors.form}
                </p>
              ) : null}

              <Button type="submit" width="full" loading={submitting}>
                Daftarkan dan buat kartu
              </Button>
            </form>
          </Card>

          <div className={styles.rightStack}>
            {createdCard ? (
              <Card tone="accent" className="print-card">
                <h2>Pindai untuk menyimpan kartu</h2>
                <div className={styles.qrRow}>
                  <Hover3D touchInteractive className={styles.qrHover}>
                    <div
                      className={styles.qrBox}
                      role="img"
                      aria-label={`Kode QR kartu ${createdCard.code}`}
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                  </Hover3D>
                  <div className={styles.qrMeta}>
                    <span className={styles.cardCode} translate="no">
                      {createdCard.code}
                    </span>
                    <span className="text-small muted">
                      {createdCard.bookingCode} · {createdCard.size} orang
                    </span>
                    <div className={`${styles.qrActions} no-print`}>
                      <Link
                        href={`/k/${createdCard.code}`}
                        className={styles.openCardLink}
                      >
                        <ExternalLink
                          size={16}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <span>Buka kartu</span>
                      </Link>
                      <Button
                        variant="mini"
                        onClick={() => window.print()}
                      >
                        <Printer size={16} strokeWidth={2} aria-hidden="true" />
                        <span>Cetak</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            ) : null}

            <Card className="no-print">
              <h2>Yang dibekukan ke kartu</h2>
              <div className={styles.summaryRows}>
                <div className={styles.summaryRow}>
                  <span className="muted">Keputusan</span>
                  <span className={styles.summaryValue}>
                    {board.decisionText}
                  </span>
                </div>
                <div className={styles.summaryRow}>
                  <span className="muted">Status</span>
                  <span>{board.gate.levelLabel}</span>
                </div>
                <div className={styles.summaryRow}>
                  <span className="muted">Rekomendasi</span>
                  <span className="mono" translate="no">
                    VAR {board.rekomendasi.varNumber}
                  </span>
                </div>
              </div>
              <p className={styles.summaryNote}>
                Kartu tetap terbuka tanpa sinyal setelah dibuka pertama kali dan
                memberi tahu bila ada versi lebih baru saat sinyal kembali.
              </p>
            </Card>
          </div>
        </div>
      )}

      <Atribusi waktu={board.dataTimeWib} isStale={board.is_stale} />
      <Toast message={toast} />
    </AppShell>
  );
}
