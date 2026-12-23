#!/usr/bin/env node
// The Quarterly Review's damage milestones against Auto, coached and not (lead, Dec 22: the review is always Auto, so
// its milestones must not punish Auto; docs/decisions/daily/quarterly-milestones.md). Each (week, lead) sample is one
// review set up as the page deals it (app/today/quarterly-raid.ts weeklySetup, today's Boss rules) and played as the
// page plays it, stretch by stretch, by one corner:
//   uncoached: the agent keeps its opening plan and no call is made;
//   a plan's id (content/quarterly-review.json coaching.plans): that call at every pause;
//   reactive: at every pause, the first call while the agent has more than half its HP, else the second call
//     (it reads only the HP bar the page shows, so a player can follow it).
// Prints each corner's damage quantiles and how often it reaches each milestone in content/packs.json. Deterministic.
//   node --experimental-strip-types scripts/measure/quarterly-milestones.mjs [weeks=208] [corner...] [--damages] [--json]
import { COACHING, coach, playStretch, reviewDamage, reviewDone, startReview } from "../../app/today/quarterly-coaching.ts";
import { withEdition } from "../../app/play/editions.ts";
import { weeklySetup } from "../../app/today/quarterly-raid.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { weeklyMilestones } from "../../engine/economy/weekly-milestones.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";

/** The review's table (app/today/quarterly-review-panel.tsx REVIEW_TABLE). */
const REVIEW_TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };

/** The calls a coach can make: every plan but the opening one. */
export const callPlans = () => COACHING.plans.map((plan) => plan.id).filter((id) => id !== COACHING.opening);

/** A corner's call at a pause (null: no call), from what the page shows: the agent's HP against its full HP. */
function cornerCall(corner, agentHp, maxHp) {
  if (corner === "uncoached") return null;
  if (corner !== "reactive") return corner;
  const [press, cover] = callPlans();
  return agentHp * 2 > maxHp ? press : cover;
}

/** One review on today's Boss rules, played to the end by `corner`: the damage it deals. */
export function reviewRun({ week, lead }, corner) {
  const { fighterId: _lead, opponentId: _manager, edition, ...dealt } = weeklySetup(week, lead, [], "second-printing", false);
  const review = startReview({ ...dealt, table: withEdition(REVIEW_TABLE, edition) });
  const maxHp = review.session.game.players[0].maxHp;
  for (let stretch = 0; stretch < 200 && !reviewDone(review); stretch += 1) {
    const played = playStretch(review);
    const call = played.done ? null : cornerCall(corner, played.hp[0], maxHp);
    if (call) coach(review, call);
  }
  return reviewDamage(review);
}

const WEEK_LEADS = 3;
/** `weeks` ISO weeks from 2027-W01 on (52 a year), three leads each, spread over the fighters. A shorter run is a prefix. */
export function reviewSamples(weeks) {
  return Array.from({ length: weeks }, (_, index) => `${2027 + Math.floor(index / 52)}-W${String((index % 52) + 1).padStart(2, "0")}`)
    .flatMap((week, index) => Array.from({ length: WEEK_LEADS }, (__, offset) => ({ week, lead: FIGHTER_CARDS[(index * 7 + offset * 13) % FIGHTER_CARDS.length].catalogId })));
}

/** One corner's damages over `weeks` seeded weeks, sample by sample. */
export const cornerDamages = (weeks, corner) => reviewSamples(weeks).map((sample) => reviewRun(sample, corner));

/** The share of `damages` reaching `threshold`. */
export const reachShare = (damages, threshold) => damages.filter((damage) => damage >= threshold).length / damages.length;

/** Damage quantiles and the share of reviews reaching each milestone. */
export function milestoneReach(damages, milestones) {
  const sorted = [...damages].sort((left, right) => left - right);
  const at = (share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  const reach = milestones.map((milestone) => ({ damage: milestone.damage, share: reachShare(damages, milestone.damage) }));
  return { reviews: damages.length, p25: at(0.25), median: at(0.5), p75: at(0.75), p90: at(0.9), reach };
}

/**
 * How far a call could lift the share reaching `threshold`, at most: the upper end of the 95% interval of the paired
 * difference (call minus no call, review by review on the same samples). Below zero, the call lowers the share beyond
 * the samples' noise; at or above zero, it does not.
 */
export function pairedUpperBound(uncoached, called, threshold) {
  const differences = uncoached.map((damage, index) => Number(called[index] >= threshold) - Number(damage >= threshold));
  const count = differences.length;
  const mean = differences.reduce((total, value) => total + value, 0) / count;
  const variance = differences.reduce((total, value) => total + (value - mean) ** 2, 0) / Math.max(1, count - 1);
  return mean + 1.96 * Math.sqrt(variance / count);
}

async function main() {
  const args = process.argv.slice(2);
  const weeks = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 208);
  const named = args.filter((arg) => !/^\d+$/.test(arg) && !arg.startsWith("--"));
  const corners = named.length ? named : ["uncoached", ...callPlans(), "reactive"];
  const milestones = weeklyMilestones(loadEconomy().packs.earnRules);
  const damages = Object.fromEntries(corners.map((corner) => [corner, cornerDamages(weeks, corner)]));
  const out = { weeks, ...Object.fromEntries(Object.entries(damages).map(([corner, list]) => [corner, milestoneReach(list, milestones)])) };
  if (args.includes("--damages")) out.damages = damages;
  console.log(JSON.stringify(out, null, args.includes("--json") ? 0 : 2));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
