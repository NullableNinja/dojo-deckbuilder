// The Spare Uniform's retry (owner decision, Dec 12), game-wide: a knockout with a Spare Uniform packed puts the player
// back in at half HP, and the opponent keeps the damage dealt before the knockout. The retry is the same fight going
// on, so the opponent's seat starts on the HP it had when the player went down. The Corporate Ladder reads it here;
// app/career/spare-uniform.ts keeps the app's import-free copy for the match filer. Pure.

/**
 * The opponent's seat for a bout: full HP, or on a Spare Uniform retry the HP they had at the knockout. A carried HP
 * is at least 1 and never above full. `carried` is absent (null or undefined) on a first attempt.
 */
export function opponentSeat(fullHp, carried) {
  const hp = typeof carried === "number" && Number.isFinite(carried) ? Math.max(1, Math.min(fullHp, Math.round(carried))) : fullHp;
  return { maxHp: fullHp, hp };
}
