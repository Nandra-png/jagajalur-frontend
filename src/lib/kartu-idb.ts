"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { KartuData } from "@/components/kartu/types";

interface KartuDB extends DBSchema {
  cards: {
    key: string;
    value: KartuData;
  };
}

const DB_NAME = "jagajalur-kartu-v1";
const DB_VERSION = 1;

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

export async function readCard(kode: string): Promise<KartuData | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await getDb();
    const item = await db.get("cards", kode.toUpperCase());
    return item ?? null;
  } catch {
    return null;
  }
}

export async function saveCard(data: KartuData): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await getDb();
    await db.put("cards", {
      ...data,
      code: data.code.toUpperCase(),
    });
  } catch {
    // Non-fatal in private browsing or quota-limited contexts
  }
}

export async function listSavedCards(): Promise<KartuData[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  try {
    const db = await getDb();
    return await db.getAll("cards");
  } catch {
    return [];
  }
}
