import { describe, expect, it } from "vitest";
import { basisChanged, makeDecisionBasis } from "@/lib/decision-basis";
import type { GateBoardResponse } from "@/lib/types";

function board(zoneId: string, level: number): GateBoardResponse {
  return {
    rekomendasi: { id: zoneId },
    gate: { level },
  } as unknown as GateBoardResponse;
}

describe("K-6: the decision must be bound to the recommendation the manager read", () => {
  it("snapshots the zone id and level", () => {
    expect(makeDecisionBasis(board("SMR-v1", 3))).toEqual({
      zoneId: "SMR-v1",
      level: 3,
    });
  });

  it("reports no change while the recommendation is stable", () => {
    const basis = makeDecisionBasis(board("SMR-v1", 3));
    expect(basisChanged(basis, board("SMR-v1", 3))).toBe(false);
  });

  it("detects a new recommendation arriving from a silent poll", () => {
    const basis = makeDecisionBasis(board("SMR-v1", 3));
    expect(basisChanged(basis, board("SMR-v2", 3))).toBe(true);
  });

  it("detects a level change", () => {
    const basis = makeDecisionBasis(board("SMR-v1", 3));
    expect(basisChanged(basis, board("SMR-v1", 4))).toBe(true);
  });

  it("treats an absent basis as unchanged (nothing to rebind)", () => {
    expect(basisChanged(null, board("SMR-v2", 4))).toBe(false);
  });
});
