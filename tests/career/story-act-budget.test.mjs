// Story's act budget (lead, Dec 23; docs/decisions/economy-story-curve.md SC-1..SC-4; content/packs.json
// earnRules.storyActs). The full planned docket's first play, by hand, stays at 40-50% of the level curve; no act
// counts more than its budget plus 10%; acts already live are never cut (scale 1, the same pay per chapter); and an
// act's pay scale reaches the payroll through the bout's act, as data.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { boutChapter } from "../../app/story/story-chapter.ts";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { loadEconomyInputs } from "../../scripts/lib/economy-inputs.mjs";
import { measuredArcs, plannedStoryDocket, storyCreditCeiling, storyEnv } from "../../scripts/measure/story-credit-measure.mjs";

const env = storyEnv();
const acts = economy.packs.earnRules.storyActs.acts;
const planned = plannedStoryDocket(economy, env);
const BAND = [0.4, 0.5];
const OVER_BUDGET = 1.1;
/** Acts I-IV's first play per live chapter, by hand, on the day of the decision: never cut retroactively. */
const LIVE_RATE = 873;
const RETROACTIVE = ["I", "II", "III", "IV"];

test("the full planned docket's first play lands at 40-50% of the level curve", () => {
  assert.ok(planned.share >= BAND[0] && planned.share <= BAND[1], `the planned docket is ${(100 * planned.share).toFixed(1)}% of the curve (${Math.round(planned.firstPlay)} of ${planned.top})`);
});

test("no act counts more than its budget plus 10%", () => {
  for (const act of planned.byAct) {
    assert.ok(act.share <= act.budget * OVER_BUDGET, `Act ${act.act}: ${(100 * act.share).toFixed(1)}% against a budget of ${(100 * act.budget).toFixed(1)}%`);
  }
});

test("Acts I-IV keep today's pay: scale 1 and the same first play per live chapter", () => {
  for (const act of RETROACTIVE) assert.equal(acts[act].payScale, 1, `Act ${act}'s pay scale`);
  for (const act of planned.byAct.filter((entry) => RETROACTIVE.includes(entry.act) && entry.liveChapters > 0)) {
    assert.equal(act.liveFirstPlay / act.liveChapters, LIVE_RATE, `Act ${act.act}: ${act.liveFirstPlay} over ${act.liveChapters} live chapters`);
  }
  assert.equal(planned.rate, LIVE_RATE, "the converted rate the unconverted acts are projected at");
});

test("every act with arcs has a budget, and its planned chapters are its arcs (one chapter per converted arc)", () => {
  const arcsByAct = new Map();
  for (const arc of env.pkg.arcs.values()) arcsByAct.set(arc.act, (arcsByAct.get(arc.act) ?? 0) + 1);
  assert.deepEqual([...arcsByAct.keys()].sort(), Object.keys(acts).sort());
  for (const [act, arcs] of arcsByAct) assert.equal(acts[act].plannedChapters, arcs, `Act ${act}: ${arcs} arcs`);
});

test("the live pin is unchanged by the act budget (every act at scale 1)", () => {
  const scaled = storyCreditCeiling(economy, env, { arcs: measuredArcs() });
  const unscaled = storyCreditCeiling(economy, env, { arcs: measuredArcs(), scaled: false });
  assert.equal(scaled.firstPlay, unscaled.firstPlay);
  assert.equal(scaled.ceiling, unscaled.ceiling);
});

// ---------- The payroll reads the act's scale through the receipt ----------

const { packs, cards, options } = loadEconomyInputs();
const withScale = (act, payScale) => createEconomy({ ...packs, earnRules: { ...packs.earnRules, storyActs: { ...packs.earnRules.storyActs, acts: { ...packs.earnRules.storyActs.acts, [act]: { ...packs.earnRules.storyActs.acts[act], payScale } } } } }, cards, null, options);

function storyWin(economyUnderTest, extra) {
  const base = { mode: "quick-duel", table: "vs-bots", rounds: 7, difficulty: "student", promotions: 2, opponents: 1, day: "2027-03-02" };
  const warm = economyUnderTest.applyMatchResult(economyUnderTest.newCareer({ profileId: "act-budget", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 }), { ...base, result: "win", matchId: "warm" }).state;
  return economyUnderTest.applyMatchResult(warm, { ...base, result: "win", matchId: "priced", ...extra }).payroll;
}

test("an act's pay scale scales its Story bouts' Merit, and nothing else", () => {
  const half = withScale("V", 0.5);
  const full = storyWin(half, { event: "saga", act: "I" });
  const scaled = storyWin(half, { event: "saga", act: "V" });
  assert.ok(full.merit > 0);
  assert.ok(Math.abs(scaled.merit - full.merit / 2) <= 2, `Act V at 0.5 paid ${scaled.merit} against ${full.merit}`);
  assert.deepEqual(storyWin(half, { act: "V" }), storyWin(half, {}), "a bout that is not Story ignores an act");
  assert.deepEqual(storyWin(economy, { event: "saga", act: "V" }), storyWin(economy, { event: "saga" }), "at scale 1 an act changes nothing");
  assert.deepEqual(storyWin(economy, { event: "saga", act: "XIV" }), storyWin(economy, { event: "saga" }), "an act with no entry pays at 1");
});

test("a Story bout carries its chapter's act from the engine to the receipt's event", () => {
  assert.deepEqual(boutChapter({ kind: "fight", chapterId: "ch-002-1", slot: "fight1", act: "I" }), { chapter: "ch-002-1", slot: "fight1", act: "I" });
  assert.deepEqual(boutChapter({ kind: "fight", chapterId: "ch-002-1", act: null }), { chapter: "ch-002-1" });
});
