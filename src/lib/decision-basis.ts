import type { GateBoardResponse } from "./types";

/** The recommendation a manager actually read when they started deciding. */
export interface DecisionBasis {
  zoneId: string;
  level: number;
}

export function makeDecisionBasis(board: GateBoardResponse): DecisionBasis {
  return { zoneId: board.rekomendasi.id, level: board.gate.level };
}

/**
 * True when the board moved away from the basis the decision was formed on.
 * A silent poll must not rebind a pending decision, so callers clear it.
 */
export function basisChanged(
  basis: DecisionBasis | null,
  board: GateBoardResponse
): boolean {
  if (!basis) return false;
  return basis.zoneId !== board.rekomendasi.id || basis.level !== board.gate.level;
}
