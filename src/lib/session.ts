import crypto from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { backendEnabled } from "@/lib/backend/client";
import { getSessionInfo } from "@/lib/backend/source";
import { SESSION_COOKIE_NAME } from "@/lib/cookie-name";

export { SESSION_COOKIE_NAME };
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionUser {
  email: string;
  role: "pengelola";
  orgName: string;
  exp: number;
}

const SESSION_SECRET_MIN_LENGTH = 32;

function getSecret(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < SESSION_SECRET_MIN_LENGTH) {
    throw new Error(
      `SESSION_SECRET wajib diisi, minimal ${SESSION_SECRET_MIN_LENGTH} karakter.`
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function createSessionToken(
  user: Omit<SessionUser, "exp">
): { token: string; maxAge: number } {
  const payload: SessionUser = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(encoded);
  return { token: `${encoded}.${sig}`, maxAge: SESSION_TTL_SECONDS };
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expected = signPayload(encoded);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionUser;
    if (
      typeof parsed.email !== "string" ||
      parsed.role !== "pengelola" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  await io();

  // With BACKEND_URL set, the cookie belongs to the API and only the API can
  // verify its seal. Asking it is the single source of truth; verifying locally
  // would always fail because the signing keys differ.
  if (backendEnabled()) {
    const info = await getSessionInfo();
    if (!info.authenticated || !info.user) return null;
    return {
      email: info.user.email ?? "",
      role: "pengelola",
      orgName: info.user.orgName ?? "",
      exp: Math.floor(Date.now() / 1000) + 60,
    };
  }

  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

// Simple in-memory sliding-window rate limiter (5 attempts / 15 min per IP for login; 30/min for cards)
const rateBuckets = new Map<string, number[]>();
const MAX_RATE_BUCKETS = 10_000;

export function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const entries = (rateBuckets.get(bucketKey) ?? []).filter((t) => t > cutoff);

  if (entries.length >= limit) {
    const oldest = entries[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(bucketKey, entries);
    return { allowed: false, retryAfterSec };
  }

  entries.push(now);
  rateBuckets.set(bucketKey, entries);

  // Keep the map bounded: drop empty buckets, then the oldest keys.
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    for (const [key, times] of rateBuckets) {
      if (times.length === 0) rateBuckets.delete(key);
    }
    while (rateBuckets.size > MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey === undefined) break;
      rateBuckets.delete(oldestKey);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}
