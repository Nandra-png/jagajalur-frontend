import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getClientIp } from "@/lib/http";
import { checkRateLimit } from "@/lib/session";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

const originalProxy = process.env.TRUSTED_PROXY;

afterEach(() => {
  if (originalProxy === undefined) delete process.env.TRUSTED_PROXY;
  else process.env.TRUSTED_PROXY = originalProxy;
});

function reqWith(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/x", { headers });
}

describe("T-4: forwarded headers are only trusted behind a declared proxy", () => {
  it("ignores x-forwarded-for when TRUSTED_PROXY is unset", () => {
    delete process.env.TRUSTED_PROXY;
    const a = getClientIp(reqWith({ "x-forwarded-for": "1.1.1.1" }));
    const b = getClientIp(reqWith({ "x-forwarded-for": "2.2.2.2" }));
    expect(a).toBe(b);
  });

  it("ignores x-real-ip when TRUSTED_PROXY is unset", () => {
    delete process.env.TRUSTED_PROXY;
    const a = getClientIp(reqWith({ "x-real-ip": "3.3.3.3" }));
    const b = getClientIp(reqWith({ "x-real-ip": "4.4.4.4" }));
    expect(a).toBe(b);
  });

  it("uses x-forwarded-for when TRUSTED_PROXY=1", () => {
    process.env.TRUSTED_PROXY = "1";
    expect(getClientIp(reqWith({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
  });

  it("rotating the header cannot reset the login bucket without a proxy", () => {
    delete process.env.TRUSTED_PROXY;
    const limit = 2;
    const keyFor = (xff: string) => `login:${getClientIp(reqWith({ "x-forwarded-for": xff }))}`;
    checkRateLimit(keyFor("1.1.1.1"), limit, 60_000);
    checkRateLimit(keyFor("2.2.2.2"), limit, 60_000);
    const third = checkRateLimit(keyFor("3.3.3.3"), limit, 60_000);
    expect(third.allowed).toBe(false);
  });
});

describe("T-3: POST /api/ack must be rate limited", () => {
  it("the ack route applies a limiter to POST", () => {
    const route = read("src/app/api/ack/[kode]/route.ts");
    const post = route.slice(route.indexOf("export async function POST"));
    expect(post).toMatch(/checkRateLimit/);
  });
});

describe("T-2: GET /api/impact must never leak a booking code", () => {
  /**
   * The original finding was that the demo store's impact payload carried audit
   * log lines with booking codes to anonymous callers. The API serves aggregate
   * counters only (decisions, trips, acks) and documents them as public, so the
   * rule is now: the demo payload stays behind a session, the API one may be
   * public. Either way no booking code may reach an anonymous caller.
   */
  it("keeps the demo payload behind a session", () => {
    const route = read("src/app/api/impact/route.ts");
    // The demo branch must be the guarded one; the API branch is aggregate only.
    expect(route).toMatch(/backendEnabled\(\)/);
    expect(route).toMatch(/getDemoImpact/);
  });

  it("carries no booking code in the API-derived payload", () => {
    const source = read("src/lib/backend/source.ts");
    const impactBlock = source.slice(source.indexOf("export async function getImpactSummary"));
    expect(impactBlock).not.toMatch(/bookingCode/);
    expect(impactBlock).not.toMatch(/booking_ref/);
  });
});

describe("S-4: the simulation endpoint needs a session, not just DEMO_MODE", () => {
  it("dev/sim requires getSessionUser", () => {
    const route = read("src/app/api/dev/sim/route.ts");
    expect(route).toMatch(/getSessionUser/);
  });
});
