"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/domain/AppShell";
import { KartuPage } from "@/components/kartu/KartuPage";
import type { KartuData } from "@/components/kartu/types";
import { readCard, saveCard } from "@/lib/kartu-idb";

export type ApiCard = KartuData & {
  newer_available: boolean;
  newer_text?: string;
  needs_check?: boolean;
};

export interface KartuRouteClientProps {
  kode: string;
  initialCard: ApiCard | null;
  authenticated: boolean;
}

export function KartuRouteClient({
  kode,
  initialCard,
  authenticated,
}: KartuRouteClientProps) {
  const [data, setData] = useState<KartuData | null>(initialCard);
  const [offline, setOffline] = useState(false);
  const [changed, setChanged] = useState(Boolean(initialCard?.needs_check));
  const [newer, setNewer] = useState<{
    text: string;
    onLoad: () => void;
  } | null>(
    initialCard?.newer_available
      ? {
          text: initialCard.newer_text ?? initialCard.decisionText,
          onLoad: () => {
            void (async () => {
              const res = await fetch(
                `/api/cards/${encodeURIComponent(kode)}?refresh=1`,
                { cache: "no-store" }
              );
              if (!res.ok) return;
              const fresh: ApiCard = await res.json();
              await saveCard(fresh);
              setData(fresh);
              setChanged(Boolean(fresh.needs_check));
              setNewer(null);
            })();
          },
        }
      : null
  );
  const [notFoundState, setNotFoundState] = useState(false);

  useEffect(() => {
    let alive = true;

    async function syncCard() {
      const local = await readCard(kode);
      if (alive && local && !initialCard) {
        setData(local);
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (alive) {
          setOffline(true);
          if (!local && !initialCard) setNotFoundState(true);
        }
        return;
      }

      try {
        const res = await fetch(`/api/cards/${encodeURIComponent(kode)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 404 && !local) {
            if (alive) setNotFoundState(true);
            return;
          }
          throw new Error(String(res.status));
        }

        const api: ApiCard = await res.json();
        if (!alive) return;

        setOffline(false);
        setNotFoundState(false);
        setChanged(Boolean(api.needs_check));

        if (!local) {
          setData(api);
          await saveCard(api);
        } else if (
          api.contentHash !== local.contentHash &&
          api.newer_available
        ) {
          setData(local);
          setNewer({
            text: api.newer_text ?? api.decisionText,
            onLoad: async () => {
              const refreshRes = await fetch(
                `/api/cards/${encodeURIComponent(kode)}?refresh=1`,
                { cache: "no-store" }
              );
              const fresh: ApiCard = refreshRes.ok
                ? await refreshRes.json()
                : api;
              await saveCard(fresh);
              setData(fresh);
              setChanged(Boolean(fresh.needs_check));
              setNewer(null);
            },
          });
        } else {
          setData(api);
          await saveCard(api);
          if (api.newer_available) {
            setNewer({
              text: api.newer_text ?? api.decisionText,
              onLoad: async () => {
                const refreshRes = await fetch(
                  `/api/cards/${encodeURIComponent(kode)}?refresh=1`,
                  { cache: "no-store" }
                );
                if (!refreshRes.ok) return;
                const fresh: ApiCard = await refreshRes.json();
                await saveCard(fresh);
                setData(fresh);
                setChanged(Boolean(fresh.needs_check));
                setNewer(null);
              },
            });
          } else {
            setNewer(null);
          }
        }
      } catch {
        if (alive) {
          setOffline(true);
          if (!local && !initialCard) setNotFoundState(true);
        }
      }
    }

    void syncCard();

    const onOffline = () => {
      if (alive) setOffline(true);
    };
    const onOnline = () => {
      void syncCard();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    return () => {
      alive = false;
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [kode, initialCard]);

  if (notFoundState && !data) {
    return (
      <AppShell surface="kartu" authenticated={authenticated}>
        <div
          style={{
            maxWidth: 340,
            margin: "0 auto",
            background: "#fff",
            color: "#1C2A33",
            borderRadius: 16,
            padding: 20,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <h1>Kartu tidak ditemukan</h1>
          <p className="muted">
            Kode kartu <span className="mono">{kode.toUpperCase()}</span> tidak
            ditemukan di server maupun penyimpanan offline perangkat ini.
          </p>
          <Link href="/k/K7Q2MX9RTA">Buka kartu contoh</Link>
        </div>
      </AppShell>
    );
  }

  if (!data) {
    return (
      <AppShell surface="kartu" authenticated={authenticated}>
        <div style={{ maxWidth: 340, margin: "0 auto", color: "#E6F0EE" }}>
          Memuat kartu…
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell surface="kartu" bareMain authenticated={authenticated}>
      <KartuPage
        data={data}
        offline={offline}
        changed={changed}
        newer={newer}
        backHref="/kartu"
      />
    </AppShell>
  );
}
