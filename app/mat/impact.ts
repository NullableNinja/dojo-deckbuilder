// One impact language for a hit, wherever it lands (lead, Dec 22: the mat and the auto-battle reel feel the same). How
// big a hit is reads from its share of the target's full HP, so a 3 on a 9 HP Mailroom clerk lands as hard as a 9 on a
// 28 HP fighter; how long the strike freezes on contact, how the stage shakes on a heavy one, and how the K.O. is held.
// Durations here are the only copies; presentation only (the engine's damage is never read for a rule).

/** The beat freezes on contact this long at 1x before the target recoils, divided by the playback rate (kept with reduced
 * motion: it is a pause). */
export const HIT_STOP_MS = 70;
/**
 * A damage number's pop never plays shorter than this, at any speed, so it is readable for about 180 ms or more at 4x
 * (docs/decisions/gold-stars/reel-readability.md); and it stays on stage at least POP_KEPT_MS after it lands, past the
 * next beat if that comes sooner (it never delays it).
 */
export const POP_SHORTEST_MS = 420;
export const POP_KEPT_MS = 520;
/** A heavy hit (a quarter of full HP or more) shakes the stage for two frames, this far; never with reduced motion or at 4x. */
export const SHAKE_MS = 66;
export const SHAKE_PX = 4;
/** The K.O.: the finishing strike plays this much slower, and the "K.O.!" word holds this long before the stamp. */
export const KO_SLOW = 1.6;
/** The finishing blow freezes this long on contact at 1x, divided by the playback rate (docs/decisions/gold-stars/ko-moment.md
 * GS-44); it is taken from the finishing beat's own time, which KO_SLOW already lengthens, so no reel plays longer. */
export const KO_HIT_STOP_MS = 120;
export const KO_HOLD_MS = 1200;
export const KO_WORD = "K.O.!";

/** Tiers by share of full HP, biggest first: the damage number's scale, whether the hit is heavy (the shake), and how much
 * longer its beat holds. Close tiers below heavy, so a -3, a -4 and a -5 on a 30 HP fighter each read differently. */
const TIERS = [
  { share: 0.25, scale: 1.75, heavy: true, extraMs: 500 },
  { share: 0.18, scale: 1.56, heavy: false, extraMs: 300 },
  { share: 0.14, scale: 1.42, heavy: false, extraMs: 200 },
  { share: 0.11, scale: 1.28, heavy: false, extraMs: 140 },
  { share: 0.08, scale: 1.15, heavy: false, extraMs: 80 },
  { share: 0, scale: 1, heavy: false, extraMs: 0 },
] as const;

export type Impact = { share: number; scale: number; heavy: boolean; extraMs: number };

/** How hard `damage` lands on a fighter of `maxHp`: a blocked or empty hit is the smallest tier. */
export function impactOf(damage: number, maxHp: number): Impact {
  const share = damage > 0 ? damage / Math.max(1, maxHp) : 0;
  const tier = TIERS.find((entry) => share >= entry.share) ?? TIERS[TIERS.length - 1];
  return { share, scale: tier.scale, heavy: tier.heavy, extraMs: tier.extraMs };
}
