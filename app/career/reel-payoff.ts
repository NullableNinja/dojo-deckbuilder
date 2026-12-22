// The reel's payoff beat (docs/decisions/gold-stars/reel-payoff.md): what one bout did for its fighter, built from a
// filing (or the same filing's forecast): the Payroll the reward door returned and the fighter's Personnel record before
// and after. Nothing here files, pays or counts; payoffOf is pure. Its shape and words: app/career/reel-payoff-model.ts.
import { careerStore, economy, GOLD_STAR_REWARD, type Payroll } from "./career.ts";
import { fileMatch, readPersonnel, sealsFor, sealStepOf, type FighterRecord, type MatchInput, type Seal, type SealStep } from "./personnel.ts";
import { levelMeritOf } from "../result/payroll-reveal.ts";
import type { LevelRun, Payoff, SealTick } from "./reel-payoff-model.ts";

type Progress = { level: number; into: number; span: number; maxed?: boolean };
/** The level track as the payoff reads it (economy.levelProgress), passed in so the model stays pure. */
export type LevelProgressOf = (merit: number) => Progress;

/** Each seal's count and target, in the words the player knows from the Seals tab (app/career/personnel.ts sealsFor). */
const SEAL_COUNTS: Record<Seal["id"], { unit: SealTick["unit"]; of: number; count: (record: FighterRecord) => number }> = {
  bronze: { unit: "matches", of: 3, count: (record) => record.matches },
  silver: { unit: "wins", of: 5, count: (record) => record.wins },
  gold: { unit: "wins", of: 12, count: (record) => record.wins },
};

/** The Gold Seal's other half (app/career/personnel.ts sealsFor: one of the wins inside 6 rounds), once its wins are in. */
const GOLD_FAST_WIN = "a win inside 6 rounds";

/** The first seal the fighter had still to earn, when this match moved its count; null when it moved none. */
export function sealTick(step: SealStep): SealTick | null {
  const next = sealsFor(step.before).find((seal) => !seal.earned);
  if (!next) return null;
  const counts = SEAL_COUNTS[next.id];
  const from = Math.min(counts.of, step.before ? counts.count(step.before) : 0);
  const to = Math.min(counts.of, counts.count(step.after));
  const earned = sealsFor(step.after).find((seal) => seal.id === next.id)?.earned ?? false;
  // The Gold Seal can be earned with its count already full: the twelfth win came earlier, this one was inside 6 rounds.
  if (to === from && !earned) return null;
  const needs = !earned && next.id === "gold" && to === counts.of ? { needs: GOLD_FAST_WIN } : {};
  return { name: next.name, from, to, of: counts.of, unit: counts.unit, earned, ...needs };
}

/** Gold Stars among the rewards of the levels and quarters this payroll crossed. */
export const payrollStars = (payroll: Pick<Payroll, "levels">) =>
  payroll.levels.reduce((sum, milestone) => sum + milestone.rewards.filter((reward) => reward.kind === GOLD_STAR_REWARD).reduce((count, reward) => count + (reward.count ?? 1), 0), 0);

// Rounded down, so the bar never reads full before the level is reached.
const pct = ({ into, span }: Progress) => (span ? Math.max(0, Math.min(100, Math.floor((into / span) * 100))) : 100);

/** The bar's run for a payroll that moved the Clearance Level, `meritAfter` being the career's level Merit after it. */
export function levelRun(payroll: Pick<Payroll, "eligible" | "merit" | "counted" | "meritFromTickets">, meritAfter: number, progressOf: LevelProgressOf): LevelRun | null {
  const moved = levelMeritOf(payroll);
  if (!payroll.eligible || moved <= 0) return null;
  const before = progressOf(meritAfter - moved);
  const after = progressOf(meritAfter);
  // A career already at the top Clearance Level has no bar left to move.
  if (before.maxed && after.maxed) return null;
  return { from: { level: before.level, pct: pct(before) }, to: { level: after.level, pct: pct(after) } };
}

/**
 * The payoff of one bout: its seal tick, Gold Stars and level run, from the filing's payroll (null: none, as for a rival
 * bout or no career) and seal step (null: the match files no Personnel record). `name`: the fighter's, for the sentence.
 * Null when nothing moved.
 */
export function payoffOf({ name, payroll, step, meritAfter, progressOf }: { name: string; payroll: Payroll | null; step: SealStep | null; meritAfter: number; progressOf: LevelProgressOf }): Payoff | null {
  const seal = step ? sealTick(step) : null;
  const paid = payroll?.eligible ? payroll : null;
  const stars = paid ? payrollStars(paid) : 0;
  const level = paid ? levelRun(paid, meritAfter, progressOf) : null;
  if (!seal && !stars && !level) return null;
  return { fighter: name, seal, stars, level };
}

/** The career's level Merit now, as the payroll slip reads it (app/career/career-payroll.tsx). */
const meritNow = () => careerStore.get().state?.merit ?? 0;

/** The payoff of a bout just filed (Story Ringside, the pop-up): the career already holds its Merit. */
export const filedPayoff = (name: string, payroll: Payroll | null, step: SealStep | null) =>
  payoffOf({ name, payroll, step, meritAfter: meritNow(), progressOf: economy.levelProgress });

/** The payoff of a bout about to be filed (the Ladder files when its reel closes): the career's Merit plus the forecast's. */
export const forecastPayoff = (name: string, forecast: Payroll | null, step: SealStep | null) =>
  payoffOf({ name, payroll: forecast, step, meritAfter: meritNow() + (forecast?.eligible ? levelMeritOf(forecast) : 0), progressOf: economy.levelProgress });

/** The step filing this match would make now, with nothing written: the payoff of a bout shown before it files (the Ladder). */
export function previewSealStep(input: MatchInput): SealStep | null {
  const before = readPersonnel();
  return sealStepOf(before, fileMatch(before, input));
}
