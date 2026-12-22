// How long each reel beat holds at 1x, and when its strike lands (lead, Dec 22: rhythm, not uniform beats). A strike holds
// today's attack beat at the least and longer as it lands harder (app/mat/impact.ts), with the freeze on contact added; the
// finishing strike of a knockout plays slower; a status beat that moves HP holds as long as a strike. No beat is ever
// shorter than today's attack (decision 153's spirit). A watched reel's level credit counts the seconds it played
// (scripts/measure/reel-seconds.mjs measures them), not its beats. Pure.
import { BEAT_MS, type ReelBeat } from "./bout-reel.ts";
import { HIT_STOP_MS, KO_SLOW, impactOf } from "./impact.ts";

/** Where in its beat a strike lands: the wind-up takes this share of the beat's base length. */
const LANDS_AT = 0.45;

type MaxHp = readonly [number, number];

/** The strike that ends a bout by knockout (the next beat is that finish). */
export function finishingBlow(beat: ReelBeat | undefined, next: ReelBeat | undefined): boolean {
  return beat?.kind === "attack" && beat.damage > 0 && next?.kind === "finish" && (next.reason === "knockout" || next.reason === "simultaneous-knockout");
}

/** The impact of a strike beat on its target, or null for any other beat. */
export function beatImpact(beat: ReelBeat | null | undefined, maxHp: MaxHp) {
  return beat?.kind === "attack" ? impactOf(beat.damage, maxHp[1 - beat.attacker]) : null;
}

/** How long `beat` holds at 1x, given the beat after it (`next`) and both fighters' full HP. */
export function reelBeatMs(beat: ReelBeat, next: ReelBeat | undefined, maxHp: MaxHp): number {
  if (beat.kind === "attack") {
    const impact = beatImpact(beat, maxHp)!;
    const base = BEAT_MS.attack * (finishingBlow(beat, next) ? KO_SLOW : 1);
    return Math.round(base + impact.extraMs + (beat.damage > 0 ? HIT_STOP_MS : 0));
  }
  if (beat.kind === "status") return Math.max(BEAT_MS.status, BEAT_MS.attack);
  return BEAT_MS[beat.kind];
}

/** When a strike beat's blow lands, from the beat's start at 1x. */
export function reelLandsAtMs(beat: ReelBeat, next: ReelBeat | undefined): number {
  return Math.round(BEAT_MS.attack * LANDS_AT * (finishingBlow(beat, next) ? KO_SLOW : 1));
}

/** The reel's face-off before its first beat, at 1x. */
export const REEL_OPENING_MS = 700;

/**
 * How long a reel plays on screen at 1x: its face-off and every beat's hold, as the dialog's watched clock adds them
 * (app/mat/bout-reel-dialog.tsx). A watched Ladder reel's level credit is its watched seconds over this
 * (engine/economy/watched-source.mjs).
 */
export function reelPlannedSeconds(beats: readonly ReelBeat[], maxHp: MaxHp): number {
  const ms = REEL_OPENING_MS + beats.reduce((sum, beat, index) => sum + reelBeatMs(beat, beats[index + 1], maxHp), 0);
  return Math.round(ms) / 1000;
}
