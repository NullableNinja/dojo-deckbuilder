/**
 * The `aimAtParts` game-plan habit (engine/bots/difficulty.mjs GAME_PLAN_HABITS): an Attack the judgement chose against
 * a Boss is aimed at an intact armor part instead whenever the engine offers that same play aimed at one (its `part`,
 * engine/bosses/boss-v2-game.mjs getLegalActions), the first part offered. A Quarterly Review raid's "break it" call
 * (docs/quarterly-review-v2.md). Without the habit, or with no part offered, the chosen action is returned unchanged.
 */
export function aimedAtPart(profile, legalActions, chosen) {
  if (!profile.aimAtParts || chosen?.type !== "play-attack" || chosen.part) return chosen;
  const aimed = legalActions.find((action) => action.type === "play-attack" && action.part && action.cardId === chosen.cardId);
  return aimed ? { ...chosen, part: aimed.part } : chosen;
}
