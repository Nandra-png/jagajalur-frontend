"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { AppShell } from "@/components/domain/AppShell";
import { jamWIB } from "@/components/kartu/format";
import { Atribusi } from "@/components/domain/Atribusi";
import type { KartuData } from "@/components/kartu/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import { clearCards, deleteCard, listSavedCards } from "@/lib/kartu-idb";
import styles from "./SavedCards.module.css";

export interface SampleCardItem {
  code: string;
  bookingCode: string;
  gateName: string;
  volcanoName: string;
  decisionText: string;
}

export function SavedCardsClient({
  sampleCards,
  authenticated,
}: {
  sampleCards: SampleCardItem[];
  authenticated: boolean;
}) {
  const router = useRouter();
  const [savedCards, setSavedCards] = useState<KartuData[]>([]);
  const [codeInput, setCodeInput] = useState("");
  const [error, setError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  async function handleDelete(code: string) {
    await deleteCard(code);
    setSavedCards(await listSavedCards());
  }

  async function handleClearAll() {
    await clearCards();
    setSavedCards([]);
    setConfirmClear(false);
  }

  useEffect(() => {
    void listSavedCards().then(setSavedCards);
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
            Pilih kartu di bawah atau masukkan kode 10 karakter dari QR gerbang.
            Kartu yang sudah pernah dibuka tersimpan di perangkat agar tetap
            terbaca tanpa sinyal.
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
                      {c.tripCode} · {c.volcano} ({c.gateName})
                    </span>
                    <span className="text-small muted">
                      {c.decisionText} · data per {jamWIB(c.dataAt)} WIB
                    </span>
                  </div>
                  <span className={styles.itemRight}>
                    <span className={styles.itemCode} translate="no">
                      {c.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.code)}
                      aria-label={`Hapus kartu ${c.code} dari perangkat ini`}
                    >
                      Hapus
                    </button>
                    <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
            <div style={{ marginTop: 12 }}>
              {confirmClear ? (
                <span>
                  Hapus semua kartu di perangkat ini?{" "}
                  <button type="button" onClick={() => void handleClearAll()}>
                    Ya, hapus
                  </button>{" "}
                  <button type="button" onClick={() => setConfirmClear(false)}>
                    Batal
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmClear(true)}>
                  Hapus semua kartu di perangkat ini
                </button>
              )}
            </div>
          </Card>
        ) : null}

        <Card>
          <h2>Pilih kartu uji aktif</h2>
          <div className={styles.list}>
            {sampleCards.map((c) => (
              <Link key={c.code} href={`/k/${c.code}`} className={styles.item}>
                <div className={styles.itemLeft}>
                  <span className={styles.itemTitle}>
                    {c.bookingCode} · {c.volcanoName} ({c.gateName})
                  </span>
                  <span className="text-small muted">{c.decisionText}</span>
                </div>
                <span className={styles.itemRight}>
                  <span className={styles.itemCode} translate="no">
                    {c.code}
                  </span>
                  <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </Card>
        <Atribusi waktu="data contoh" />
      </div>
    </AppShell>
  );
}
