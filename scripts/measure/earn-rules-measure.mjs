// The measured numbers behind content/packs.json earnRules.ideas (docs/cleanup/pages-combo-ideas.md F5).
//
//   node scripts/measure/earn-rules-measure.mjs
//
// Every rate comes from progression-measure's seeded simulation of the real payout code; only the Hiring Round's run
// shape (picks, bouts until 3 hires or 2 warning slips) is assumed, in HIRING below. Pure and deterministic.
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { Rng } from "../../engine/rng.mjs";
import { SESSION, modeRate } from "./progression-measure.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";

/** A Hiring Round: 8 picks of 1-of-3, then bouts until 3 hires (wins) or 2 warning slips (losses). */
export const HIRING = { hires: 3, strikes: 2, draftMinutes: 2, runs: 4000, seed: 21 };

/** Average bouts and minutes of one Hiring Round, and the average hires it files. */
export function hiringRunShape({ winRate = SESSION.winRate, matchMinutes = SESSION.matchMinutes } = {}, shape = HIRING) {
  const rng = new Rng(shape.seed);
  let bouts = 0, hires = 0;
  for (let run = 0; run < shape.runs; run += 1) {
    let wins = 0, losses = 0;
    while (wins < shape.hires && losses < shape.strikes) { bouts += 1; if (rng.next() < winRate) wins += 1; else losses += 1; }
    hires += wins;
  }
  const boutsPerRun = bouts / shape.runs;
  return { boutsPerRun, hiresPerRun: hires / shape.runs, minutesPerRun: shape.draftMinutes + boutsPerRun * matchMinutes };
}

/**
 * The measured idea numbers: the Job Board full-board bonus's Merit (none since lane 34: the board's fees alone reach the
 * Ladder's rate, scripts/measure/job-board-measure.mjs), and the Hiring Round's Merit per hire
 * that lifts a run (whose bouts already pay as Quick Duels) to the Corporate Ladder's Merit per minute.
 */
export function measureEarnRules(economy = loadEconomy()) {
  const quickDuel = modeRate(economy, "quick-duel");
  const ladder = modeRate(economy, "ladder");
  const run = hiringRunShape();
  const gapPerRun = ((ladder - quickDuel) / 60) * run.minutesPerRun;
  return {
    rates: { quickDuel, ladder },
    run,
    fullBoardMerit: 0,
    meritPerHire: Math.max(0, Math.round(gapPerRun / run.hiresPerRun / 5) * 5),
  };
}

function main() {
  const result = measureEarnRules();
  console.log(`Merit per hour toward the level: Quick Duel ${result.rates.quickDuel}, Corporate Ladder ${result.rates.ladder}`);
  console.log(`Hiring Round: ${result.run.boutsPerRun.toFixed(2)} bouts, ${result.run.hiresPerRun.toFixed(2)} hires, ${result.run.minutesPerRun.toFixed(1)} min a run`);
  console.log(`  meritPerHire (lifts a run to the Ladder's rate): ${result.meritPerHire}`);
  console.log(`Job Board full-board bonus: ${result.fullBoardMerit} Merit (a Ticket Stub instead; see job-board-measure.mjs)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
