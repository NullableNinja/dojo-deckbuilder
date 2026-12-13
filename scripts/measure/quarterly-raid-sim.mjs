#!/usr/bin/env node
// The Quarterly Review raid (docs/quarterly-review-v2.md): a seeded damage report for every raid Boss in
// content/quarterly-raid.json, each fought as the app deals it (one-stage Boss Blitz under Boss rules revision 2, your
// fighter leading the week's loaned crew), by three judgements of your seat:
//   Certified        the Certified computer judgement (engine/bots/difficulty.mjs), the brief's yardstick
//   Certified, aim   the same with the "break it" habit (aimAtParts) a raid's part phase calls for
//   your agent       the Auto agent the review coaches (content/auto-styles.json base, blind), on the opening plan
// Seeds 1..N give N weeks of the Boss's rotation (week ordinals in its cycle) and N leads. Deterministic.
//
//   node --experimental-strip-types --no-warnings scripts/measure/quarterly-raid-sim.mjs [seeds=20]
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { mechanicsHandled } from "../../engine/bosses/boss-v2-tally.mjs";
import autoStyles from "../../content/auto-styles.json" with { type: "json" };
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { RAID, raidBossFor, raidSetup } from "../../app/today/quarterly-raid.ts";

const JUDGEMENTS = [
  ["Certified", { level: "certified" }],
  ["Certified, aim", { level: "certified", habits: { aimAtParts: true } }],
  ["your agent", { level: autoStyles.base, habits: {}, peeksAtHand: autoStyles.peeksAtHand }],
];

/** The ISO weeks of 2027 onwards that deal `boss`, the first `count` of them. */
function weeksOf(boss, count) {
  const found = [];
  for (let year = 2027; found.length < count; year += 1) for (let number = 1; number <= 52 && found.length < count; number += 1) {
    const week = `${year}-W${String(number).padStart(2, "0")}`;
    if (raidBossFor(week).id === boss.id) found.push(week);
  }
  return found;
}

/** One raid played to the end by `spec`: damage to the core, rounds, mechanics handled, deepest phase, cleared. */
export function playRaid(data, week, fighterId, spec) {
  const setup = raidSetup(week, fighterId);
  const game = createSecondPrintingModeGame(data, { seed: setup.seed, mode: "dojo-drama", rosters: setup.rosters, bossProfiles: setup.bossProfiles, stagePlan: setup.bossStages, bossRevision: setup.bossRevision, bossEncounters: setup.bossEncounters });
  game.run({ policy: policyFor(spec), maxSteps: 80000 });
  const mechanics = mechanicsHandled(game.events);
  return { damage: game.boss.maxHp - game.boss.hp, rounds: game.round, handled: mechanics.handled, phase: mechanics.deepestPhase + 1, cleared: game.winner !== game.boss.id };
}

const quantile = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
const mean = (runs, key) => runs.reduce((total, run) => total + Number(run[key]), 0) / runs.length;

/** Every raid Boss × judgement over seeds 1..N: the damage distribution and the rest. */
export async function raidReport(seeds = 20) {
  const data = await loadSecondPrintingGameData();
  const leads = FIGHTER_CARDS.map((card) => card.catalogId);
  return RAID.bosses.flatMap((boss) => {
    const weeks = weeksOf(boss, seeds);
    return JUDGEMENTS.map(([label, spec]) => {
      const runs = weeks.map((week, at) => playRaid(data, week, leads[(at * 7) % leads.length], spec));
      const damage = runs.map((run) => run.damage).sort((left, right) => left - right);
      return { boss: boss.id, hp: boss.encounter.hp, label, min: damage[0], p25: quantile(damage, 0.25), median: quantile(damage, 0.5), p75: quantile(damage, 0.75), max: damage.at(-1), mean: mean(runs, "damage"), rounds: mean(runs, "rounds"), handled: mean(runs, "handled"), phase: mean(runs, "phase"), cleared: runs.filter((run) => run.cleared).length, seeds };
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const seeds = Number(process.argv[2] ?? 20);
  const rows = await raidReport(seeds);
  console.log(`Quarterly Review raid sim, ${seeds} weeks per raid Boss (seeded), damage to the core\n`);
  console.log("| Raid Boss | HP | Your seat | Min | P25 | Median | P75 | Max | Mean | Avg rounds | Avg mechanics handled | Avg phase reached | Cleared |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const row of rows) console.log(`| ${row.boss} | ${row.hp} | ${row.label} | ${row.min} | ${row.p25} | ${row.median} | ${row.p75} | ${row.max} | ${row.mean.toFixed(1)} | ${row.rounds.toFixed(1)} | ${row.handled.toFixed(1)} | ${row.phase.toFixed(1)} | ${row.cleared}/${seeds} |`);
}
