// The measured number behind content/packs.json earnRules.ideas "quota" (Hit Your Numbers, house rule Quota).
//
//   node scripts/measure/quota-measure.mjs
//
// Two seeded simulations: the real engine plays Quota bouts (engine/table-rules/quota.mjs) to find how often a seat meets
// its quota per quarter filed, and progression-measure's simulation of the real payout code gives Merit per hour of
// Quick Duel, the Corporate Ladder and Story Mode. A quarter met pays enough to lift a Quota bout (a Quick Duel with the
// rule on, a little longer for its Perk picks) to the Ladder's Merit per minute, never more, as the Hiring Round does
// (scripts/measure/earn-rules-measure.mjs). Story Mode is finite and already pays less per hour than a plain Quick Duel,
// so, like the Hiring Round, Quota is held below it per day by unitsPerDay rather than per minute. Pure and deterministic.
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { quotaReceipt } from "../../engine/table-rules/quota.mjs";
import { SESSION, modeRate } from "./progression-measure.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";

/** The seeded bouts and the assumptions: rounds of an average Quick Duel (docs/BALANCE.md) and a Perk pick's time. */
export const QUOTA = { seeds: 200, quickDuelRounds: 6.5, perkPickMinutes: 0.25 };

/** How the engine's Quota bouts go: quarters filed and met per bout, per seat, and every Perk taken. */
export async function quotaBouts({ seeds = QUOTA.seeds } = {}) {
  const data = await loadSecondPrintingGameData({ starters: "canonical" });
  let rounds = 0, quarters = 0, met = 0, seatsCounted = 0;
  const perks = new Set();
  for (let seed = 1; seed <= seeds; seed += 1) {
    const result = new SecondPrintingGame(data, { seed, table: { houseRules: ["quota"] } }).run();
    rounds += result.rounds;
    for (const seat of [0, 1]) {
      const filed = quotaReceipt(result.events, seat);
      quarters += filed.quarters; met += filed.met; seatsCounted += 1;
    }
    for (const decision of result.decisions) if (decision.pendingKind === "perk") perks.add(decision.choice.optionId);
  }
  return { roundsPerBout: rounds / seeds, quartersPerSeat: quarters / seatsCounted, metShare: met / quarters, perksTaken: [...perks].sort() };
}

/** The Merit per quarter met that lifts a Quota bout to the Ladder's Merit per minute. */
export async function measureQuota(economy = loadEconomy(), bouts = null) {
  const sim = bouts ?? await quotaBouts();
  const quickDuel = modeRate(economy, "quick-duel");
  const ladder = modeRate(economy, "ladder");
  const story = modeRate(economy, "story");
  // A Quick Duel closes this many quarters on average (a quarter still open at the K.O. is not filed).
  const quarters = Math.floor(QUOTA.quickDuelRounds) / 2;
  const metPerBout = quarters * sim.metShare;
  const minutes = SESSION.matchMinutes + quarters * QUOTA.perkPickMinutes;
  const boutMerit = (quickDuel / 60) * SESSION.matchMinutes;
  const gapPerBout = (ladder / 60) * minutes - boutMerit;
  const meritPerQuota = Math.max(0, Math.floor(gapPerBout / metPerBout / 5) * 5);
  const quotaRate = Math.round(((boutMerit + meritPerQuota * metPerBout) / minutes) * 60);
  const unitsPerDay = economy.packs.earnRules.ideas.rules.find((rule) => rule.id === "quota").unitsPerDay;
  return { rates: { quickDuel, ladder, story, quotaBout: quotaRate }, sim, quarters, metPerBout, minutes, meritPerQuota, dailyCap: meritPerQuota * unitsPerDay };
}

async function main() {
  const result = await measureQuota();
  console.log(`Merit per hour toward the level: Quick Duel ${result.rates.quickDuel}, Corporate Ladder ${result.rates.ladder}, Story ${result.rates.story}`);
  console.log(`Engine Quota bouts: ${result.sim.roundsPerBout.toFixed(1)} rounds, ${result.sim.quartersPerSeat.toFixed(2)} quarters filed a seat, ${(result.sim.metShare * 100).toFixed(1)}% met`);
  console.log(`Perks taken across the seeds: ${result.sim.perksTaken.join(", ")}`);
  console.log(`A Quick Duel with Quota: ${result.quarters} quarters, ${result.metPerBout.toFixed(2)} met, ${result.minutes.toFixed(2)} min`);
  console.log(`  merit per quarter met (lifts it to the Ladder's rate): ${result.meritPerQuota} -> ${result.rates.quotaBout} Merit/hour`);
  console.log(`  at most ${result.dailyCap} Quota Merit a day (unitsPerDay)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
