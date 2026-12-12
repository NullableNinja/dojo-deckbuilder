// The Spare Uniform's retry (owner decision, Dec 12): a knockout with a Spare Uniform packed puts the player back in at
// half HP, and the opponent keeps the damage dealt before the knockout. The retry is the same fight going on, so the
// opponent's seat starts on the HP it had when the player went down. Shared by the Corporate Ladder and Story Mode v1;
// Story Mode v2 keeps the same rule in its engine (engine/story/bouts.mjs). Tiny and import-free on purpose: the match
// filer (app/result/match-filing.ts) reads knockoutHp and must not pull card data into the Home bundle.

/**
 * The opponent's seat for a bout: full HP, or on a Spare Uniform retry the HP they had at the knockout. The retry is the
 * same fight going on, so the opponent keeps the damage (owner decision, Dec 12); a carried HP is at least 1 and never
 * above full. `carried` is absent (null or undefined) on a first attempt, or for a bout filed before this rule.
 */
export function opponentSeat(fullHp: number, carried?: number | null): { maxHp: number; hp: number } {
  const hp = typeof carried === "number" && Number.isFinite(carried) ? Math.max(1, Math.min(fullHp, Math.round(carried))) : fullHp;
  return { maxHp: fullHp, hp };
}

/**
 * The HP of the seat that knocked `human` out: the Boss's seat in a Boss Blitz, else the other seat of a duel. What a
 * Spare Uniform retry starts the opponent on.
 */
export function knockoutHp(players: readonly { hp?: number; isBoss?: boolean }[], human: number): number {
  const boss = players.findIndex((seat) => seat.isBoss);
  const other = boss >= 0 ? boss : players.findIndex((_, index) => index !== human);
  return Math.max(0, Math.round(players[other]?.hp ?? 0));
}

/** The opponent's HP on a bout card: "14 HP" fresh, "6 / 14 HP, still hurt from your last try" on a retry. */
export const opponentHpWords = ({ hp, maxHp }: { hp: number; maxHp?: number }) =>
  maxHp !== undefined && hp < maxHp ? `${hp} / ${maxHp} HP, still hurt from your last try` : `${hp} HP`;
