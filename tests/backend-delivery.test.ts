import "server-only";

import { describe, expect, it } from "vitest";
import { adaptDelivery, type WireDelivery } from "@/lib/backend/adapt";
import { isMissingRoute } from "@/lib/backend/source";

/**
 * Two decisions decide whether the app survives an older deployment:
 * telling a missing ROUTE from a missing ROW, and turning a delivery row into the
 * alert the screen renders. Both are pinned here against bodies copied from a
 * live response.
 */

describe("isMissingRoute", () => {
  it("recognises Fastify's own route-not-found body", () => {
    // This is exactly what an older deployment answered for GET /api/gates.
    expect(
      isMissingRoute({
        status: 404,
        problem: {
          message: "Route GET:/api/gates not found",
          error: "Not Found",
          statusCode: 404,
        },
      })
    ).toBe(true);
  });

  it("treats a missing record as a stop, not a fallback", () => {
    expect(
      isMissingRoute({
        status: 404,
        problem: { type: "about:blank", title: "Not Found", status: 404, detail: "gate not found" },
      })
    ).toBe(false);
  });

  it("is false for every other status", () => {
    expect(isMissingRoute({ status: 401, problem: null })).toBe(false);
    expect(isMissingRoute({ status: 500, problem: { message: "Route x not found" } })).toBe(false);
    expect(isMissingRoute({ status: 200, problem: null })).toBe(false);
  });
});

describe("adaptDelivery", () => {
  const sent: WireDelivery = {
    message:
      "SIMULASI: Rekomendasi atau status gunung berubah. Buka kartu rombongan Anda. Sumber: MAGMA Indonesia, PVMBG",
    status: "sent",
    sent_at: "2026-12-13T14:26:08.000Z",
    acked_at: null,
  };

  it("marks a simulated message and reports it as unconfirmed", () => {
    const alert = adaptDelivery("VERIFYACK1", sent);
    expect(alert.isSimulated).toBe(true);
    expect(alert.headline).toBe("Pesan darurat (simulasi)");
    expect(alert.acked).toBe(false);
    expect(alert.ackedAtWib).toBeNull();
    expect(alert.ackMinutes).toBeNull();
    expect(alert.sentAtWib).toBe("21.26");
    expect(alert.code).toBe("VERIFYACK1");
  });

  it("counts the minutes between send and confirmation", () => {
    const alert = adaptDelivery("VERIFYACK1", {
      ...sent,
      status: "acked",
      acked_at: "2026-12-13T14:31:08.000Z",
    });
    expect(alert.acked).toBe(true);
    expect(alert.ackMinutes).toBe(5);
    expect(alert.ackedAtWib).toBe("21.31");
    expect(alert.targets[0].statusText).toBe("Sudah dikonfirmasi");
  });

  it("keeps the SMS text byte-for-byte and counts it", () => {
    const alert = adaptDelivery("VERIFYACK1", sent);
    expect(alert.smsText).toBe(sent.message);
    expect(alert.smsChars).toBe(sent.message.length);
    expect(alert.smsSegments).toBe(1);
    expect(alert.detail).toBe(sent.message);
  });

  it("does not claim SIMULASI for a real message", () => {
    const alert = adaptDelivery("VERIFYACK1", {
      ...sent,
      message: "Rekomendasi gunung berubah. Buka kartu rombongan Anda.",
    });
    expect(alert.isSimulated).toBe(false);
    expect(alert.headline).toBe("Pesan darurat");
  });
});