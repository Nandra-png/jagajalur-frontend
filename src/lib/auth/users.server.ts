import "server-only";

import { timingSafeEqual } from "node:crypto";

export interface DemoUser {
  email: string;
  password: string;
  orgName: string;
}

/**
 * Demo accounts. Server-side only: this module must never be imported by a
 * client component, or the passwords ship to the browser bundle.
 */
const DEMO_USERS: Record<string, Omit<DemoUser, "email">> = {
  "pengelola.uji@jagajalur.test": {
    password: "sandi-uji-demo",
    orgName: "Pengelola Gerbang Uji JagaJalur",
  },
};

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function verifyCredentials(
  email: string,
  password: string
): { email: string; orgName: string } | null {
  const normalized = email.trim().toLowerCase();
  const user = DEMO_USERS[normalized];
  if (!user) return null;
  if (!sameSecret(user.password, password)) return null;
  return { email: normalized, orgName: user.orgName };
}
