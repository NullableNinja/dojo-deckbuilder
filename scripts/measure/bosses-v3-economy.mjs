#!/usr/bin/env node
// Bosses V3 against today's Bosses, in Merit (lead, Dec 18: V3 is economy-neutral, within ±10%; docs/decisions/
// bosses-v3-quarterly.md). Two things are measured, each played by Certified Auto and paid by the real economy:
//   the Quarterly Review week: one attempt per (week, lead), set up by app/today/quarterly-raid.ts weeklySetup with the
//     V3 switch off (today's Quick Duel against the Manager) and on (the Regional Manager raid), filed through
//     matchReceipt (the mat's receipt) and the week's damage milestones (packs.json earnRules.weeklyBoss);
//   a Boss Blitz attempt: "Your ladder" and every Case, on the rules each switch position deals (app/play/boss-rules.ts),
//     paid as the Boss Blitz match it files (dojo-drama: the stage reached sets the multiplier).
// Day bonuses (first win of the day, streaks) are left out: they are the same whatever was played. Deterministic.
//   node --experimental-strip-types scripts/measure/bosses-v3-economy.mjs [weeks=40] [--json]
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { Rng } from "../../engine/rng.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { caseEncountersV3, drawLadderV3, V3_CASES } from "../../engine/bosses/v3/content.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";
import { playStretch, reviewDamage, reviewDone, startReview } from "../../app/today/quarterly-coaching.ts";
import { withEdition } from "../../app/play/editions.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { weeklySetup } from "../../app/today/quarterly-raid.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { CASE_FILES } from "../../app/play/case-files.ts";

/** The lines a match pays for itself: its result, the effort bonus and a raised stake, never a day bonus. */
const MATCH_LINES = new Set(["win", "loss", "effort", "stake"]);
const DAY = "2027-01-04";

/** The Merit a receipt pays on a fresh career, without day bonuses. */
export function matchMerit(economy, receipt) {
  const state = economy.newCareer({ profileId: "measure", createdAt: "2027-01-01T00:00:00Z", rngSeed: 1 });
  const { payroll } = economy.applyMatchResult(state, { ...receipt, day: DAY, at: null });
  return payroll.lines.filter((line) => MATCH_LINES.has(line.id)).reduce((total, line) => total + line.merit, 0);
}

/** A week's damage milestones (`milestones`, packs.json shape) as Merit, Ticket Stubs and Booster Tickets reached. */
export function milestonePay(milestones, damage) {
  const reached = milestones.filter((milestone) => damage >= milestone.damage);
  const sum = (key) => reached.reduce((total, milestone) => total + (milestone[key] ?? 0), 0);
  return { merit: sum("merit"), stubs: sum("ticket-stub"), tickets: sum("booster-ticket") };
}

/** The Boss stage a game ended on, read as the mat's receipt reads it (app/career/career-match.ts). */
const stageOf = (game) => (game.stages ?? game.bossRules?.stages)?.[game.stageIndex ?? -1]?.id;

/** The review's table (app/today/quarterly-review-panel.tsx REVIEW_TABLE). It is shared, so matchTable("weekly", ...)
 * adds only its printing: no Forge Five, no upgrades. */
const REVIEW_TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };

/** One Quarterly attempt as the review plays it: the coached agent on its opening plan, watched to the end. */
function playWeek(week, lead, live) {
  const setup = weeklySetup(week, lead, [], "second-printing", live);
  const { fighterId: _lead, opponentId: _manager, edition, ...dealt } = setup;
  const review = startReview({ ...dealt, table: withEdition(REVIEW_TABLE, edition) });
  // Played as the review page plays it: stretch by stretch to the end, the agent keeping its opening plan.
  for (let stretch = 0; stretch < 200 && !reviewDone(review); stretch += 1) playStretch(review);
  // A watched attempt files as the review files it (quarterly-review-panel.tsx fileAttempt): on Auto.
  const receipt = matchReceipt(review.session, { auto: true });
  // The receipt as V3 filed it before the review fix: its played mode and Boss stage.
  const unfixed = receipt && { ...receipt, mode: setup.mode, bossStage: stageOf(review.session.game) };
  return { damage: reviewDamage(review), won: receipt?.result === "win", receipt, unfixed };
}

const WEEK_LEADS = 3;
/** The (week, lead) samples: ISO weeks of 2027, three leads each, the same for both switch positions. */
export function weekSamples(weeks) {
  return Array.from({ length: weeks }, (_, index) => `2027-W${String(index + 1).padStart(2, "0")}`)
    .flatMap((week, index) => Array.from({ length: WEEK_LEADS }, (__, offset) => ({ week, lead: FIGHTER_CARDS[(index * 7 + offset * 13) % FIGHTER_CARDS.length].catalogId })));
}

/** The Quarterly Review's attempts on one switch position. */
export function quarterlyRuns(weeks, live) {
  return weekSamples(weeks).map(({ week, lead }) => playWeek(week, lead, live));
}

const mean = (values) => values.reduce((total, value) => total + value, 0) / Math.max(1, values.length);
const median = (values) => [...values].sort((left, right) => left - right)[Math.floor(values.length / 2)];

/** What a week of the review pays on average: one attempt's match pay and the milestones its damage reaches. */
export function quarterlyWeek(economy, runs, milestones) {
  const pays = runs.map((run) => milestonePay(milestones, run.damage));
  return {
    attempts: runs.length,
    medianDamage: median(runs.map((run) => run.damage)),
    winRate: mean(runs.map((run) => (run.won ? 1 : 0))),
    matchMerit: mean(runs.map((run) => (run.receipt ? matchMerit(economy, run.receipt) : 0))),
    matchMeritUnfixed: mean(runs.map((run) => (run.unfixed ? matchMerit(economy, run.unfixed) : 0))),
    milestoneMerit: mean(pays.map((pay) => pay.merit)),
    milestoneStubs: mean(pays.map((pay) => pay.stubs)),
    milestoneTickets: mean(pays.map((pay) => pay.tickets)),
  };
}

/** One Boss Blitz attempt on the engine, by Certified Auto: the receipt it files. */
function blitzReceipt(data, config, seed, event) {
  const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", ...config });
  const result = game.run({ policy: policyFor({ level: "certified" }), maxSteps: 150000 });
  const won = result.boss?.playersWon ?? game.winner !== game.boss.id;
  return { matchId: `blitz:${seed}`, mode: "dojo-drama", table: "vs-bots", result: won ? "win" : "loss", rounds: game.round, difficulty: "certified", promotions: 0, opponents: 1, bossStage: stageOf(game), ...(event ? { event } : {}) };
}

/** Boss Blitz on one switch position: "Your ladder" over `seeds` seeds and every Case over `seeds` seeds each. */
export function blitzAttempts(economy, data, live, seeds) {
  const seedList = Array.from({ length: seeds }, (_, index) => index + 1);
  const ladder = seedList.map((seed) => blitzReceipt(data, live ? { bossRevision: 3, bossEncounters: drawLadderV3(new Rng(seed)) } : {}, seed));
  const cases = live
    ? V3_CASES.flatMap((file) => seedList.map((seed) => blitzReceipt(data, { bossRevision: 3, bossEncounters: caseEncountersV3(file.id) }, seed, "case")))
    : CASE_FILES.flatMap((file) => seedList.map((seed) => blitzReceipt(data, { bossProfiles: file.bosses }, seed, "case")));
  const summary = (receipts) => ({
    attempts: receipts.length,
    winRate: mean(receipts.map((receipt) => (receipt.result === "win" ? 1 : 0))),
    merit: mean(receipts.map((receipt) => matchMerit(economy, receipt))),
    // Rounds an attempt lasts: the time it takes, for Merit by the minute.
    rounds: mean(receipts.map((receipt) => receipt.rounds)),
    // Where attempts end: `<stage> <result>` counts, the Boss stage each one filed.
    endings: receipts.reduce((counts, receipt) => ({ ...counts, [`${receipt.bossStage} ${receipt.result}`]: (counts[`${receipt.bossStage} ${receipt.result}`] ?? 0) + 1 }), {}),
  });
  return { ladder: summary(ladder), cases: summary(cases) };
}

async function main() {
  const args = process.argv.slice(2);
  const weeks = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 40);
  const economy = loadEconomy();
  const data = await loadSecondPrintingGameData();
  const weekly = economy.packs.earnRules.weeklyBoss;
  const v2Runs = quarterlyRuns(weeks, false);
  const v3Runs = quarterlyRuns(weeks, true);
  const out = {
    weeks,
    quarterly: {
      v2: quarterlyWeek(economy, v2Runs, weekly.milestones),
      v3Unchanged: quarterlyWeek(economy, v3Runs, weekly.milestones),
      v3: quarterlyWeek(economy, v3Runs, weekly.milestonesByBossRevision?.["3"] ?? weekly.milestones),
      v2Damage: v2Runs.map((run) => run.damage),
      v3Damage: v3Runs.map((run) => run.damage),
    },
    blitz: { v2: blitzAttempts(economy, data, false, 20), v3: blitzAttempts(economy, data, true, 20) },
  };
  console.log(JSON.stringify(out, null, args.includes("--json") ? 0 : 2));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
