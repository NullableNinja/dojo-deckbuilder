// How loud a celebration effect plays (Overhaul v2 FX). Pure, so Node tests it; app/ui/fx/use-fx.ts feeds it the live
// preferences. Reduced motion always wins and gives the static twin; autopilot (Story auto-roll, the Ladder's
// auto-continue) plays the quiet tier; otherwise the player's Impact intensity setting decides. Fast mode halves the time.
export type EffectIntensity = "quiet" | "standard" | "high";
export type FxTier = "static" | "quiet" | "standard" | "high";

export type FxInputs = { reduced: boolean; intensity: EffectIntensity; autopilot?: boolean; fast?: boolean };
export type Fx = { tier: FxTier; animate: boolean; ms: (base: number) => number; pieces: number };

const PIECES: Record<FxTier, number> = { static: 6, quiet: 8, standard: 18, high: 30 };

export function fxFor({ reduced, intensity, autopilot = false, fast = false }: FxInputs): Fx {
  const tier: FxTier = reduced ? "static" : autopilot ? "quiet" : intensity;
  return { tier, animate: tier !== "static", ms: (base) => (fast ? Math.round(base / 2) : base), pieces: PIECES[tier] };
}

/** A small seeded random (mulberry32): the same moment always throws the same pieces. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
