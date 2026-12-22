// Story replay pay is counted per fight, across runs (content/packs.json earnRules.storyReplay.slotShares; lead, Dec
// 22): each fight of a chapter (its slot: lap, board tile or the run's nth event fight, and kind) pays in full once,
// half once, then nothing, whether or not the chapter was won, so Story pays for its content once over. First-time pay
// is unchanged.
import assert from "node:assert/strict";
import test from "node:test";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { economy } from "../../app/career/career.ts";
import { boutChapter } from "../../app/story/story-chapter.ts";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { boutSetup, createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";

const ENV = demoEnv();
const DAY = "2027-03-02";
const fresh = () => economy.newCareer({ profileId: "slot-pay", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
let ids = 0;
const receiptFor = (setup, result) => ({ matchId: `slot-${(ids += 1)}`, mode: "quick-duel", table: "vs-bots", result, rounds: 7, difficulty: "certified", promotions: 1, opponents: 1, event: "saga", day: DAY, ...boutChapter(setup) });

/** The bouts one run of parry-1 deals on `seed`, played by the engine's own autopilot. */
function runBouts(seed) {
  let state = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed });
  const bouts = [];
  for (let guard = 0; guard < 3000 && state.status === "active"; guard += 1) {
    const setup = boutSetup(ENV, state);
    if (setup && bouts.at(-1)?.slot !== setup.slot) bouts.push(setup);
    state = step(ENV, state, autoAction(ENV, state)).state;
  }
  return bouts;
}

/** Files a run whose routine fights are won and whose boss is lost (the chapter never finishes); returns its Merit. */
function fileLostRun(state, bouts) {
  let merit = 0;
  for (const setup of bouts) {
    const { state: next, payroll } = economy.applyMatchResult(state, receiptFor(setup, setup.kind === "boss" ? "loss" : "win"));
    state = next;
    merit += payroll.merit;
  }
  return { state, merit };
}

test("every bout names its fight, the same fight on every run whatever the seed", () => {
  const runs = [1, 2, 3, 4, 5].map(runBouts);
  for (const bouts of runs) for (const setup of bouts) assert.match(setup.slot, /^lap\d+:[\w-]+:(fight|elite|carbon|boss)$/);
  assert.ok(runs.every((bouts) => bouts.some((setup) => setup.slot === "lap3:t01:boss")), "the boss is one fight on every run");
  assert.deepEqual(boutChapter(runs[0][0]).slot, runs[0][0].slot, "the receipt carries it");
});

test("a lost-boss loop of 10 runs pays at most 1.5x one run's fights", () => {
  const bouts = runBouts(2);
  let state = fresh();
  const first = fileLostRun(state, bouts);
  state = first.state;
  let total = first.merit;
  for (let run = 1; run < 10; run += 1) { const next = fileLostRun(state, bouts); state = next.state; total += next.merit; }
  assert.ok(first.merit > 0);
  assert.ok(total <= first.merit * 1.5, `10 runs paid ${total}, one run ${first.merit}`);
});

test("across runs on different seeds, each fight pays in full once and half once, then nothing", () => {
  let state = fresh();
  let total = 0;
  const fullOnce = new Map();
  for (let seed = 1; seed <= 10; seed += 1) {
    for (const setup of runBouts(seed)) {
      const { state: next, payroll } = economy.applyMatchResult(state, receiptFor(setup, setup.kind === "boss" ? "loss" : "win"));
      if (!fullOnce.has(setup.slot)) fullOnce.set(setup.slot, payroll.merit);
      state = next;
      total += payroll.merit;
    }
  }
  const content = [...fullOnce.values()].reduce((sum, merit) => sum + merit, 0);
  assert.ok(total <= content * 1.5 + 1, `${total} against ${content} for the fights met`);
});

test("a fight's second pay is half its Merit and no Tickets; its third pays nothing; first-time pay is unchanged", () => {
  const setup = { kind: "fight", chapterId: "parry-1", slot: "lap1:t18:fight" };
  const plain = economy.applyMatchResult(fresh(), { ...receiptFor(setup, "win"), slot: undefined }).payroll;
  let state = fresh();
  const pays = [];
  for (let time = 0; time < 3; time += 1) { const { state: next, payroll } = economy.applyMatchResult(state, receiptFor(setup, "win")); state = next; pays.push(payroll); }
  assert.deepEqual([pays[0].merit, pays[0].tickets], [plain.merit, plain.tickets], "first time: as before");
  // Against a fight never paid, filed from the same career (so day bonuses and the streak are the same).
  const before = economy.applyMatchResult(fresh(), receiptFor(setup, "win")).state;
  const unpaid = economy.applyMatchResult(before, receiptFor({ ...setup, slot: "lap1:a2:elite" }, "win")).payroll;
  const again = economy.applyMatchResult(before, receiptFor(setup, "win")).payroll;
  assert.equal(again.merit, unpaid.lines.filter((line) => line.id !== "story-replay").reduce((sum, line) => sum + Math.round(line.merit / 2), 0));
  assert.deepEqual([again.tickets, again.stubs], [0, 0]);
  assert.equal(pays[2].merit, 0);
  assert.ok(pays[1].counted <= pays[1].merit, "level credit follows the Merit paid");
  assert.equal(state.storySlots["saga:parry-1:lap1:t18:fight"], 3);
  // A loss counts as a pay too: the fight was played.
  const lost = economy.applyMatchResult(fresh(), receiptFor({ ...setup, slot: "lap1:t04:fight" }, "loss")).state;
  assert.equal(lost.storySlots["saga:parry-1:lap1:t04:fight"], 1);
});

test("the rule is data: without slotShares a fight pays by its chapter's finishes alone", () => {
  const { storyReplay, ...earn } = economy.packs.earnRules;
  const { slotShares: _slotShares, ...chapterOnly } = storyReplay;
  const without = createEconomy({ ...economy.packs, earnRules: { ...earn, storyReplay: chapterOnly } }, [], null);
  const setup = { kind: "fight", chapterId: "parry-1", slot: "lap1:t18:fight" };
  let state = without.newCareer({ profileId: "slot-off", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
  state = without.applyMatchResult(state, receiptFor(setup, "win")).state;
  const second = without.applyMatchResult(state, receiptFor(setup, "win")).payroll;
  const other = without.applyMatchResult(state, receiptFor({ ...setup, slot: "lap1:a2:elite" }, "win")).payroll;
  assert.equal(second.merit, other.merit);
});

test("a fight's pays survive a merge of two devices' copies (the larger count wins) and a save without any stays without", () => {
  const setup = { kind: "fight", chapterId: "parry-1", slot: "lap1:t18:fight" };
  const start = fresh();
  const once = economy.applyMatchResult(start, receiptFor(setup, "win")).state;
  const twice = economy.applyMatchResult(once, receiptFor(setup, "win")).state;
  assert.equal(economy.mergeCareers(once, twice).storySlots["saga:parry-1:lap1:t18:fight"], 2);
  assert.equal(economy.mergeCareers(twice, start).storySlots["saga:parry-1:lap1:t18:fight"], 2);
  assert.equal("storySlots" in economy.mergeCareers(start, start), false);
});
