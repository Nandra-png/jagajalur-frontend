"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { KartuData } from "@/components/kartu/types";

interface StoredCard extends KartuData {
  /** ISO timestamp of when this device saved the card. */
  savedAtIso: string;
}

interface KartuDB extends DBSchema {
  cards: {
    key: string;
    value: StoredCard;
  };
}

const DB_NAME = "jagajalur-kartu-v1";
const DB_VERSION = 1;

/** Cards expire so a shared gate device does not keep yesterday's parties forever. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Hard cap on stored cards per device. */
const MAX_CARDS = 20;

let dbPromise: Promise<IDBPDatabase<KartuDB>> | null = null;

function getDb(): Promise<IDBPDatabase<KartuDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KartuDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("cards")) {
          db.createObjectStore("cards", { keyPath: "code" });
        }
      },
    });
  }
  return dbPromise;
}

function isUsable(card: StoredCard, now: number): boolean {
  const savedAt = Date.parse(card.savedAtIso);
  return Number.isFinite(savedAt) && now - savedAt <= MAX_AGE_MS;
}

export async function readCard(kode: string): Promise<KartuData | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await getDb();
    const item = await db.get("cards", kode.toUpperCase());
    if (!item) return null;
    if (!isUsable(item, Date.now())) {
      await db.delete("cards", item.code);
      return null;
    }
    const card: KartuData = { ...item };
    delete (card as Partial<StoredCard>).savedAtIso;
    return card;
  } catch {
    return null;
  }
}

export async function saveCard(data: KartuData): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await getDb();
    const code = data.code.toUpperCase();
    await db.put("cards", { ...data, code, savedAtIso: new Date().toISOString() });
    await pruneCards();
  } catch {
    // Non-fatal in private browsing or quota-limited contexts
  }
}

export async function deleteCard(kode: string): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await getDb();
    await db.delete("cards", kode.toUpperCase());
  } catch {
    // Non-fatal
  }
}

export async function clearCards(): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await getDb();
    await db.clear("cards");
  } catch {
    // Non-fatal
  }
}

/** Drops expired cards, then the oldest ones beyond MAX_CARDS. */
export async function pruneCards(): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await getDb();
    const all = await db.getAll("cards");
    const now = Date.now();

    for (const card of all) {
      if (!isUsable(card, now)) {
        await db.delete("cards", card.code);
      }
    }

    const alive = all
      .filter((c) => isUsable(c, now))
      .sort((a, b) => Date.parse(b.savedAtIso) - Date.parse(a.savedAtIso));
    for (const card of alive.slice(MAX_CARDS)) {
      await db.delete("cards", card.code);
    }
  } catch {
    // Non-fatal
  }
}

export async function listSavedCards(): Promise<KartuData[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  try {
    await pruneCards();
    const db = await getDb();
    const all = await db.getAll("cards");
    return all.map((entry) => {
      const card: KartuData = { ...entry };
      delete (card as Partial<StoredCard>).savedAtIso;
      return card;
    });
  } catch {
    return [];
  }
}
