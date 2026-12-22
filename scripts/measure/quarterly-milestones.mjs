#!/usr/bin/env node
// The Quarterly Review's damage milestones against Auto, coached and not (lead, Dec 22: the review is always Auto, so
// its milestones must not punish Auto; docs/decisions/daily/auto-mode-audit.md). Each (week, lead) sample is one review
// set up as the page deals it (app/today/quarterly-raid.ts weeklySetup, today's Boss rules) and played as the page plays
// it, stretch by stretch, by one corner (CORNERS):
//   uncoached: the agent keeps its opening plan, no call is made;
//   all-out, cover-up: that plan from the first call on;
//   coached: every call made by `coachedCall`, which reads only the HP bar the page shows at the pause.
// Prints each corner's damage quantiles and how often it reaches each milestone in content/packs.json. Deterministic.
//   node --experimental-strip-types scripts/measure/quarterly-milestones.mjs [weeks=208] [corner...] [--damages] [--json]
import { coach, playStretch, reviewDamage, reviewDone, startReview } from "../../app/today/quarterly-coaching.ts";
import { withEdition } from "../../app/play/editions.ts";
import { weeklySetup } from "../../app/today/quarterly-raid.ts";
import { weeklyMilestones } from "../../engine/economy/weekly-milestones.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";

/** The review's table (app/today/quarterly-review-panel.tsx REVIEW_TABLE). */
const REVIEW_TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };

/**
 * The coached corner's call at a pause: cover up while the agent has lost more than half its HP, else go all out.
 * It reads only the HP bars the page shows, so a player can follow it.
 */
export function coachedCall(stretch) {
  const [agentHp] = stretch.hp;
  return agentHp * 2 < stretch.maxHp ? "cover-up" : "all-out";
}

/** The corners: each one's call at a pause (null: no call). */
export const CORNERS = {
  uncoached: () => null,
  "all-out": () => "all-out",
  "cover-up": () => "cover-up",
  coached: coachedCall,
};

/** One review on today's Boss rules, played to the end by `corner` (a CORNERS key): the damage it deals. */
export function reviewRun({ week, lead }, corner) {
  const { fighterId: _lead, opponentId: _manager, edition, ...dealt } = weeklySetup(week, lead, [], "second-printing", false);
  const review = startReview({ ...dealt, table: withEdition(REVIEW_TABLE, edition) });
  const maxHp = review.session.game.players[0].maxHp;
  for (let stretch = 0; stretch < 200 && !reviewDone(review); stretch += 1) {
    const played = playStretch(review);
    const call = played.done ? null : CORNERS[corner]({ ...played, maxHp });
    if (call) coach(review, call);
  }
  return reviewDamage(review);
}

/** Damages in order and the share of reviews reaching each milestone. */
export function milestoneReach(damages, milestones) {
  const sorted = [...damages].sort((left, right) => left - right);
  const at = (share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  const reach = milestones.map((milestone) => ({ damage: milestone.damage, share: damages.filter((damage) => damage >= milestone.damage).length / damages.length }));
  return { reviews: damages.length, p25: at(0.25), median: at(0.5), p75: at(0.75), p90: at(0.9), reach };
}

const WEEK_LEADS = 3;
/** `weeks` ISO weeks from 2027-W01 on (52 a year), three leads each, spread over the fighters. */
export function reviewSamples(weeks) {
  return Array.from({ length: weeks }, (_, index) => `${2027 + Math.floor(index / 52)}-W${String((index % 52) + 1).padStart(2, "0")}`)
    .flatMap((week, index) => Array.from({ length: WEEK_LEADS }, (__, offset) => ({ week, lead: FIGHTER_CARDS[(index * 7 + offset * 13) % FIGHTER_CARDS.length].catalogId })));
}

/** Each of `corners` over `weeks` seeded weeks: the damages, sample by sample. */
export function cornerDamages(weeks, corners = Object.keys(CORNERS)) {
  const samples = reviewSamples(weeks);
  return Object.fromEntries(corners.map((corner) => [corner, samples.map((sample) => reviewRun(sample, corner))]));
}

async function main() {
  const args = process.argv.slice(2);
  const weeks = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 208);
  const milestones = weeklyMilestones(loadEconomy().packs.earnRules);
  const named = args.filter((arg) => arg in CORNERS);
  const damages = cornerDamages(weeks, named.length ? named : undefined);
  const out = { weeks, ...Object.fromEntries(Object.entries(damages).map(([corner, list]) => [corner, milestoneReach(list, milestones)])) };
  if (args.includes("--damages")) out.damages = damages;
  console.log(JSON.stringify(out, null, args.includes("--json") ? 0 : 2));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
