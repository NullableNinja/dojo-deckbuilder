// Replaying a story chapter (owner, Dec 12: "maybe 1 replay for 50% and then subsequent replays gain no merit"): the
// career counts each chapter's finishes, and a chapter bout's Merit is paid at earnRules.storyReplay.meritShares
// [finishes so far]: full, then half, then nothing; the chapter stays playable. Classic chapters and Story Mode v2
// chapters follow the same rule. Also: a watched Story v2 bout's receipt records its Ringside speed (decision 268).
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { replayWords } from "../../app/replay/replay-merit.ts";
import { boutChapter } from "../../app/story/story-chapter.ts";
import { autoReceipt, controlFor, playToEnd, quickFileSagaBout, sagaBoutSession } from "../../app/story/story-bout-play.ts";
import { withEdition } from "../../app/play/editions.ts";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { boutSetup, createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";

const rules = economy.packs.earnRules.storyReplay;
const DAY = "2027-03-02";
const fresh = () => economy.newCareer({ profileId: "replay-merit", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
let ids = 0;
const receipt = (overrides = {}) => ({ matchId: `r-${(ids += 1)}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, day: DAY, ...overrides });
const pay = (state, overrides) => economy.applyMatchResult(state, receipt(overrides));

test("the rule is data: story chapters' event kinds and the shares full, half, nothing", () => {
  assert.deepEqual(rules.meritShares, [1, 0.5, 0]);
  assert.deepEqual(rules.events, ["story", "saga"]);
});

test("a Classic chapter: the first finish pays in full, the first replay half, later replays no Merit", () => {
  const chapter = { event: "story", chapter: "DDB-CHR-CORE-001/001-chapter-1", finishes: true };
  // A control career plays the same matches with no chapter named: what each would pay in full.
  let state = fresh();
  let control = fresh();
  const paid = [];
  const fullPay = [];
  for (let play = 0; play < 4; play += 1) {
    const result = pay(state, chapter); state = result.state; paid.push(result.payroll.merit);
    const plain = pay(control, { event: "story" }); control = plain.state; fullPay.push(plain.payroll.merit);
  }
  const full = fullPay[0];
  assert.equal(paid[0], fullPay[0], "the first finish pays in full");
  assert.ok(Math.abs(paid[1] - fullPay[1] / 2) <= 3, `the first replay pays half: ${paid[1]} of ${fullPay[1]}`);
  assert.deepEqual(paid.slice(2), [0, 0], "later replays pay no Merit");
  assert.equal(state.storyFinishes["story:DDB-CHR-CORE-001/001-chapter-1"], 4);
  const lines = pay(state, chapter).payroll.lines;
  const replayLine = lines.find((line) => line.id === "story-replay");
  assert.deepEqual([replayLine.finishes, replayLine.share, replayLine.merit], [4, 0, 0]);
  // Another chapter, another event and a plain match are untouched.
  assert.ok(pay(state, { ...chapter, chapter: "DDB-CHR-CORE-001/001-chapter-2" }).payroll.merit > 0, "another chapter pays");
  assert.ok(pay(state, { event: "field-test" }).payroll.merit > 0);
  assert.ok(full > 0);
});

test("a loss never counts as a finish, and a v2 chapter's fights in a replay pay the replay's share", () => {
  let state = fresh();
  const boss = { event: "saga", chapter: "parry-1", finishes: true };
  state = pay(state, { ...boss, result: "loss" }).state;
  assert.equal(state.storyFinishes?.["saga:parry-1"] ?? 0, 0);
  const fight = pay(state, { event: "saga", chapter: "parry-1" });
  assert.ok(!fight.payroll.lines.some((line) => line.id === "story-replay"), "before the first finish, full Merit");
  state = pay(state, boss).state;
  const replayFight = pay(state, { event: "saga", chapter: "parry-1" });
  assert.equal(replayFight.payroll.lines.find((line) => line.id === "story-replay").share, 0.5);
});

test("a chapter won before the career counted finishes pays a replay's share at once; devices merge the larger count", () => {
  const state = fresh();
  const known = pay(state, { event: "saga", chapter: "parry-2", finishes: true, finishedBefore: 1 });
  assert.equal(known.payroll.lines.find((line) => line.id === "story-replay").share, 0.5);
  assert.equal(known.state.storyFinishes["saga:parry-2"], 2);
  assert.equal(economy.chapterReplayShare(state, "saga", "parry-2", 1), 0.5);
  assert.equal(economy.chapterReplayShare(known.state, "saga", "parry-2"), 0);
  assert.equal(economy.chapterReplayShare(state, "saga", "parry-3"), 1);
  const merged = economy.mergeCareers({ ...state, storyFinishes: { "saga:a": 2, "saga:b": 1 } }, { ...state, storyFinishes: { "saga:a": 1, "saga:c": 3 } });
  assert.deepEqual(merged.storyFinishes, { "saga:a": 2, "saga:b": 1, "saga:c": 3 });
});

test("Story v2 bouts name their chapter: the boss finishes it, and the Saga says when it is already won", () => {
  const env = demoEnv();
  let state = createChapterRun(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 4, carry: { chaptersWon: ["parry-1"] } });
  for (let guard = 0; guard < 400 && state.queue[0]?.kind !== "bout"; guard += 1) state = step(env, state, autoAction(env, state)).state;
  const setup = boutSetup(env, state);
  assert.equal(setup.chapterId, "parry-1");
  assert.equal(setup.chapterWon, true);
  assert.deepEqual(boutChapter({ kind: "fight", chapterId: "parry-1" }), { chapter: "parry-1" });
  assert.deepEqual(boutChapter({ kind: "boss", chapterId: "parry-1", chapterWon: true }), { chapter: "parry-1", finishes: true, finishedBefore: 1 });
  assert.deepEqual(boutChapter({}), {});
});

test("a watched bout's receipt records how it was watched: its fastest speed, and any part skipped as unwatched", () => {
  assert.deepEqual(controlFor(10, "watched"), { turns: 10, autoTurns: 10 });
  assert.deepEqual(controlFor(10, "watched", { speed: 4 }), { turns: 10, autoTurns: 10, watchedSpeeds: { 4: 10 } });
  assert.deepEqual(controlFor(10, "watched", { speed: 2, skippedShare: 0.3 }), { turns: 10, autoTurns: 10, unwatchedTurns: 3, watchedSpeeds: { 2: 7 } });
  assert.deepEqual(controlFor(10, "quick", { speed: 4 }), { turns: 10, autoTurns: 10, unwatchedTurns: 10 });
  const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  const BOUT = { protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed: 9, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }], kind: "boss", chapterId: "parry-1" };
  const { session, game } = sagaBoutSession(BOUT, TABLE, { kind: "saga", id: "watch", ...boutChapter(BOUT) });
  playToEnd(session, game);
  const fast = autoReceipt(session, game, "watched", { speed: 4 });
  assert.equal(fast.chapter, "parry-1");
  assert.equal(fast.finishes, true);
  assert.deepEqual(Object.keys(fast.control.watchedSpeeds), ["4"]);
  // At 4x the watched turns count less toward the level than at 1x (decision 268's weights apply to Story).
  const slow = economy.applyMatchResult(fresh(), { ...autoReceipt(session, game, "watched"), day: DAY });
  const quick = economy.applyMatchResult(fresh(), { ...fast, day: DAY });
  assert.ok(quick.payroll.counted < slow.payroll.counted, `${quick.payroll.counted} < ${slow.payroll.counted}`);
  assert.equal(quickFileSagaBout(BOUT, TABLE).receipt.chapter, "parry-1");
});

test("the chapter card's words", () => {
  assert.equal(replayWords(1), null);
  assert.equal(replayWords(0.5), "Replay: half Merit");
  assert.equal(replayWords(0), "Replay: no Merit");
  assert.equal(replayWords(0.25), "Replay: 25% Merit");
});
