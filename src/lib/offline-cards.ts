"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { TripCardPayload } from "./types";

interface JagaJalurCardDB extends DBSchema {
  cards: {
    key: string;
    value: {
      code: string;
      payload: TripCardPayload;
      savedAtIso: string;
    };
    indexes: { "by-saved": string };
  };
}

const DB_NAME = "jagajalur-cards-v1";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<JagaJalurCardDB>> | null = null;

function getDb(): Promise<IDBPDatabase<JagaJalurCardDB>> {
  if (!dbPromise) {
    dbPromise = openDB<JagaJalurCardDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("cards")) {
          const store = db.createObjectStore("cards", { keyPath: "code" });
          store.createIndex("by-saved", "savedAtIso");
        }
      },
    });
  }
  return dbPromise;
}

export async function saveCardOffline(card: TripCardPayload): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await getDb();
    await db.put("cards", {
      code: card.code.toUpperCase(),
      payload: card,
      savedAtIso: new Date().toISOString(),
    });
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function readCardOffline(
  code: string
): Promise<{ payload: TripCardPayload; savedAtIso: string } | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await getDb();
    const record = await db.get("cards", code.toUpperCase());
    if (!record) return null;
    return { payload: record.payload, savedAtIso: record.savedAtIso };
  } catch {
    return null;
  }
}

export async function listSavedCardsOffline(): Promise<TripCardPayload[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  try {
    const db = await getDb();
    const all = await db.getAllFromIndex("cards", "by-saved");
    return all.reverse().map((r) => r.payload);
  } catch {
    return [];
  }
}
