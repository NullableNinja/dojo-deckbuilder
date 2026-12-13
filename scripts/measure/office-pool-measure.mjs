#!/usr/bin/env node
// The Office Pool's seeded simulation (lane 32): how often a bracket is perfect, and what a perfect-bracket prize is worth
// in Merit per minute next to a Story bout and a Ladder bout (scripts/measure/progression-measure.mjs SESSION).
//   npm run pool:measure            40 weeks
//   npm run pool:measure -- 80      80 weeks
// Every week's seven bouts are the real engine bouts the pool plays (app/home/office-pool-bouts.ts). Two pickers fill
// brackets: a coin-flip picker (any bracket a player could fill without thinking) and a form picker that backs the
// fighter with the better record in the weeks before (the best a player can do from what the Bulletin shows).
import { readFileSync } from "node:fs";
import { emptyBracket, entrantsFor, isPerfect, pairsOf, pickWinner, poolFor, poolScore } from "../../app/home/office-pool.ts";
import { settleRound } from "../../app/home/office-pool-bouts.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { Rng } from "../../engine/rng.mjs";
import { SESSION } from "./progression-measure.mjs";

const WEEKS = Number(process.argv[2]) || 40;
const FIRST_WEEK = 3;
const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
// Every fighter (the Bulletin draws from those with drawn art, which is nearly all of them; the odds do not depend on who).
const roster = FIGHTER_CARDS.map((card) => card.catalogId);
const TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] };
/** Wall-clock minutes a week's pool takes: filling seven picks, then the seven reels at 1× (a bout's reel is ~25 s). */
const POOL_MINUTES = 1.5 + 7 * 0.45;

const record = new Map();
const formOf = (id) => { const r = record.get(id) ?? { wins: 0, bouts: 0 }; return (r.wins + 1) / (r.bouts + 2); };
function bracket(pool, choose) {
  let picks = emptyBracket();
  for (let round = 0; round < 3; round += 1) pairsOf(entrantsFor(round, pool.field, picks)).forEach(([a, b], match) => { picks = pickWinner(picks, round, match, choose(a, b)); });
  return picks;
}

const tally = { coin: { perfect: 0, points: 0 }, form: { perfect: 0, points: 0 } };
const coin = new Rng(77);
const started = Date.now();
for (let week = FIRST_WEEK; week < FIRST_WEEK + WEEKS; week += 1) {
  const pool = poolFor(week, roster);
  const pickers = { coin: bracket(pool, (a, b) => (coin.next() < 0.5 ? a : b)), form: bracket(pool, (a, b) => (formOf(a) >= formOf(b) ? a : b)) };
  let results = emptyBracket();
  for (let round = 0; round < 3; round += 1) {
    const settled = settleRound(pool, results, round, TABLE);
    for (const bout of settled.bouts) for (const id of bout.ids) {
      const r = record.get(id) ?? { wins: 0, bouts: 0 };
      record.set(id, { wins: r.wins + (bout.winner === id ? 1 : 0), bouts: r.bouts + 1 });
    }
    results = settled.results;
  }
  for (const [name, picks] of Object.entries(pickers)) { tally[name].points += poolScore(picks, results); tally[name].perfect += isPerfect(picks, results) ? 1 : 0; }
}

const merit = packs.earnRules.ideas.rules.find((rule) => rule.id === "office-pool")?.grants?.merit ?? 0;
const winMerit = packs.earnRules.matchResults.win.merit, lossMerit = packs.earnRules.matchResults.loss.merit;
const boutMerit = SESSION.winRate * winMerit + (1 - SESSION.winRate) * lossMerit + SESSION.promotions * 5;
const storyPerMinute = boutMerit / (SESSION.matchMinutes + SESSION.storyBoardMinutes);
const ladderPerMinute = (boutMerit * (packs.earnRules.eventMeritMultipliers?.["field-test"] ?? 1)) / (SESSION.matchMinutes + SESSION.ladderStopMinutes);
const fmt = (value, digits = 2) => value.toFixed(digits);
console.log(`Office Pool, ${WEEKS} seeded weeks (${Math.round((Date.now() - started) / 1000)} s); ${POOL_MINUTES} min a week; rule earnRules.ideas "office-pool" grants.merit = ${merit}`);
console.log(`Story bout ≈ ${fmt(storyPerMinute)} Merit/min · Ladder bout ≈ ${fmt(ladderPerMinute)} Merit/min (hand play, before Auto shares)`);
for (const [name, t] of Object.entries(tally)) {
  const rate = (t.perfect + 1) / (WEEKS + 128); // smoothed toward the coin flip's 1/128 so a short run is not 0
  const perMinute = (prize) => (rate * prize) / POOL_MINUTES;
  console.log(`${name.padEnd(4)}: perfect ${t.perfect}/${WEEKS} (smoothed ${fmt(rate * 100)}%), mean ${fmt(t.points / WEEKS, 1)}/12 pts; at ${merit} Merit ≈ ${fmt(perMinute(merit))} Merit/min (${fmt((perMinute(merit) / storyPerMinute) * 100, 1)}% of Story)`);
}
// The prize that keeps the best picker at a tenth of Story's Merit per minute: a weekly treat, never a job.
const best = Math.max(...Object.values(tally).map((t) => (t.perfect + 1) / (WEEKS + 128)));
console.log(`prize at 10% of Story's Merit/min for the best picker: ${Math.floor((0.1 * storyPerMinute * POOL_MINUTES) / best / 25) * 25} Merit`);
