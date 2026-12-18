/**
 * Composure (docs/bosses-v3.md §4.2): the Boss's pips. Each answer to its memo removes one; at none the Boss is
 * Flustered and loses its next Boss Turn. Pure state, no RNG, no game: the V3 Boss game calls these at its moments.
 *
 *   crack            an answer (or a card) removes pips; the last one Flusters, unless the Boss is recovering
 *   flusteredTurnPassed   the lost turn is over: full pips, and the Boss is recovering (it will act next turn)
 *   actedTurnPassed  a turn the Boss acted is over: recovery ends, and pips already gone Fluster it now
 *   refill           a new phase: full pips (a pending Flustered turn stays pending)
 */

export function createComposure(max) {
  return { max, left: max, flustered: false, recovering: false };
}

/** Remove up to `amount` pips. Returns { cracked, flustered } (flustered: this crack Flustered the Boss). */
export function crack(composure, amount = 1) {
  if (composure.flustered || composure.left === 0) return { cracked: 0, flustered: false };
  const cracked = Math.min(amount, composure.left);
  composure.left -= cracked;
  const flustered = composure.left === 0 && !composure.recovering;
  if (flustered) composure.flustered = true;
  return { cracked, flustered };
}

export function flusteredTurnPassed(composure) {
  Object.assign(composure, { flustered: false, recovering: true, left: composure.max });
}

/** Returns true when pips cracked during the recovery turn Fluster the Boss now. */
export function actedTurnPassed(composure) {
  composure.recovering = false;
  if (composure.left > 0 || composure.flustered) return false;
  composure.flustered = true;
  return true;
}

export function refill(composure) {
  composure.left = composure.max;
}
