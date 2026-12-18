// Which hand cards can guard right now (design study W1-02). The dock leads with guarding when there are any, so the better
// play is never a hidden tap behind "Take the hit". Pure: reads the open window and the hand, decides nothing for the player.
import type { EngineCard } from "./clash-engine.ts";
import type { EnginePending } from "./engine-session.ts";

/** The hand cards the open defense window offers as answers, in hand order; none outside a defense window. */
export function legalGuards(handChoice: EnginePending | null, hand: readonly EngineCard[]): EngineCard[] {
  if (handChoice?.kind !== "defense") return [];
  return hand.filter((card) => handChoice.options.some((option) => option.id === card.instanceId));
}
