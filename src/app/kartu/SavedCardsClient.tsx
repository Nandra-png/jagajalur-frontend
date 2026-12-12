"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { AppShell } from "@/components/domain/AppShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import { listSavedCardsOffline } from "@/lib/offline-cards";
import type { TripCardPayload } from "@/lib/types";
import styles from "./SavedCards.module.css";

export function SavedCardsClient({
  sampleCards,
  authenticated,
}: {
  sampleCards: Array<{
    code: string;
    bookingCode: string;
    gateName: string;
    decisionText: string;
  }>;
  authenticated: boolean;
}) {
  const router = useRouter();
  const [savedCards, setSavedCards] = useState<TripCardPayload[]>([]);
  const [codeInput, setCodeInput] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void listSavedCardsOffline().then(setSavedCards);
  }, []);

  function handleOpen(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(cleaned)) {
      setError("Masukkan 10 karakter huruf dan angka kode kartu.");
      return;
    }
    router.push(`/k/${cleaned}`);
  }

  return (
    <AppShell authenticated={authenticated}>
      <div className={styles.wrap}>
        <Card density="spacious">
          <h1>Kartu Rombongan</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            Buka kartu dengan kode 10 karakter dari QR gerbang. Kartu yang sudah
            pernah dibuka tersimpan di perangkat agar tetap terbaca tanpa
            sinyal.
          </p>

          <form className={styles.lookupForm} onSubmit={handleOpen} noValidate>
            <div className={styles.lookupInputWrap}>
              <TextField
                id="card-code-lookup"
                label="Kode kartu"
                name="code"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="K7Q2MX9RTA…"
                value={codeInput}
                error={error}
                onChange={(e) => {
                  setCodeInput(e.target.value);
                  if (error) setError("");
                }}
              />
            </div>
            <Button type="submit">Buka kartu</Button>
          </form>
        </Card>

        {savedCards.length > 0 ? (
          <Card>
            <h2>Tersimpan di perangkat (offline)</h2>
            <div className={styles.list}>
              {savedCards.map((c) => (
                <Link
                  key={c.code}
                  href={`/k/${c.code}`}
                  className={styles.item}
                >
                  <div className={styles.itemLeft}>
                    <span className={styles.itemTitle}>
                      {c.bookingCode} · {c.gateName}
                    </span>
                    <span className="text-small muted">
                      {c.decisionText} · data per {c.dataTimeWib} WIB
                    </span>
                  </div>
                  <span className={styles.itemCode} translate="no">
                    {c.code}
                  </span>
                </Link>
              ))}
            </div>
          </Card>
        ) : null}

        <Card>
          <h2>Kartu uji aktif</h2>
          <div className={styles.list}>
            {sampleCards.map((c) => (
              <Link key={c.code} href={`/k/${c.code}`} className={styles.item}>
                <div className={styles.itemLeft}>
                  <span className={styles.itemTitle}>
                    {c.bookingCode} · {c.gateName}
                  </span>
                  <span className="text-small muted">{c.decisionText}</span>
                </div>
                <span
                  style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                >
                  <span className={styles.itemCode} translate="no">
                    {c.code}
                  </span>
                  <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
