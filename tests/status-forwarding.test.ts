import { afterEach, describe, expect, it, vi } from "vitest";

// The client reads the session cookie through next/headers, which only works inside
// a request. A plain empty store is enough here: these tests are about status codes.
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

/**
 * The status code the API sent must reach the screen unchanged.
 *
 * saveGateDecision used to collapse everything except 404 and 409 into 400. A gate
 * manager screen run by an `ops` account then showed "Input tidak valid" for what was
 * really a 403, and a rate-limited registration looked like a bad form.
 */

const env = { ...process.env };

async function loadSource() {
  process.env.BACKEND_URL = "http://127.0.0.1:4000";
  vi.resetModules();
  return import("@/lib/backend/source");
}

afterEach(() => {
  process.env = { ...env };
  vi.unstubAllGlobals();
  vi.resetModules();
});

function respondOnce(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/problem+json" },
      })
    )
  );
}

describe("saveGateDecision forwards the API status", () => {
  it("keeps 403 for an account that is not a gate manager", async () => {
    respondOnce(403, {
      type: "about:blank",
      title: "Forbidden",
      status: 403,
      detail: "only a gate manager (pengelola) can do this",
    });

    const { saveGateDecision } = await loadSource();
    const result = await saveGateDecision({
      gateId: "1",
      zoneId: "4",
      levelSeen: 3,
      decision: "tutup",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
      expect(result.detail).toBe("only a gate manager (pengelola) can do this");
    }
  });

  it("keeps 409 when the recommendation changed under the decision", async () => {
    respondOnce(409, {
      type: "about:blank",
      title: "Konflik",
      status: 409,
      detail: "the recommendation or status has changed",
    });

    const { saveGateDecision } = await loadSource();
    const result = await saveGateDecision({
      gateId: "1",
      zoneId: "4",
      levelSeen: 3,
      decision: "tutup",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(409);
  });

  it("keeps 400 for a body the API rejected", async () => {
    respondOnce(400, {
      type: "about:blank",
      title: "Input tidak valid",
      status: 400,
      detail: "zone does not belong to this gate",
    });

    const { saveGateDecision } = await loadSource();
    const result = await saveGateDecision({
      gateId: "1",
      zoneId: "4",
      levelSeen: 3,
      decision: "tutup",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(400);
  });
});

describe("registerTrip forwards the API status", () => {
  it("keeps 403 for an account that cannot register a group", async () => {
    respondOnce(403, {
      type: "about:blank",
      title: "Forbidden",
      status: 403,
      detail: "only a gate manager (pengelola) can do this",
    });

    const { registerTrip } = await loadSource();
    const result = await registerTrip({
      gateId: "1",
      bookingCode: "UJI-1",
      size: 2,
      startDate: "2026-12-14",
      endDate: "2026-12-15",
      phone: "",
      consent: true,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(403);
  });

  it("keeps 429 when the login limiter refuses", async () => {
    respondOnce(429, {
      type: "about:blank",
      title: "Terlalu banyak",
      status: 429,
      detail: "slow down",
    });

    const { registerTrip } = await loadSource();
    const result = await registerTrip({
      gateId: "1",
      bookingCode: "UJI-2",
      size: 2,
      startDate: "2026-12-14",
      endDate: "2026-12-15",
      phone: "",
      consent: true,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(429);
  });
});
