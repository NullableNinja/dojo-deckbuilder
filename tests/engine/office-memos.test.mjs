// Office Memos (engine/table-rules/memo.mjs, content/memos.json): a memo is only table options plus a scoring goal.
// A memo applied to a seeded game plays exactly the game the same options make by hand; every preset passes the
// engine's own table-option check; memos from outside are sanitised; the Memo of the Day is one stable daily preset.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import memosJson from "../../content/memos.json" with { type: "json" };
import { playOut, quickDuel, secondPrintingData, stableHash } from "../fixtures/game.mjs";
import { dailyMemo, judgeMemoGoal, memoFileProblems, memoHouseRules, memoSwitches, memoTableOptions, presetsOn, sanitizeMemo, tableWithMemo } from "../../engine/table-rules/memo.mjs";
import { memoOfTheDay } from "../../engine/run/memo.mjs";

const definition = secondPrintingData.definition;
const replayDigest = (game) => stableHash({ events: game.events, winner: game.winner, round: game.round, hp: game.players.map((player) => player.hp) });

test("the memos file is clean: every preset's table passes the engine's table options check", () => {
  assert.deepEqual(memoFileProblems(memosJson, definition), []);
});

test("the checker catches an unknown house rule, an assist, a bad goal and a second daily preset", () => {
  const bad = { ...memosJson, presets: [...memosJson.presets,
    { id: "x1", title: "X", line: "", table: { houseRules: ["no-such-rule"] } },
    { id: "x2", title: "Y", line: "", table: { houseRules: ["care-package"] } },
    { id: "x3", title: "Z", line: "", table: {}, goal: "no-such-clause" },
    { id: "x4", daily: true, title: "W", line: "", table: {} },
  ] };
  const problems = memoFileProblems(bad, definition).join("\n");
  for (const words of ["no-such-rule", "care-package", "no-such-clause", "daily preset"]) assert.match(problems, new RegExp(words));
});

test("a memo applied to a seeded game equals the same table options set by hand", () => {
  for (const preset of memosJson.presets) {
    for (const seed of [3, 11]) {
      const byMemo = playOut(quickDuel({ seed, table: tableWithMemo({}, preset) }));
      const byHand = playOut(quickDuel({ seed, table: { ...preset.table } }));
      assert.deepEqual(byMemo.tableOptions, byHand.tableOptions, `${preset.id} seed ${seed}: table options`);
      assert.equal(replayDigest(byMemo), replayDigest(byHand), `${preset.id} seed ${seed}: the bout`);
    }
  }
});

test("an empty memo is the default table, and a memo's switches change the recorded table", () => {
  assert.deepEqual(playOut(quickDuel({ seed: 5, table: memoTableOptions({ table: {} }) })).tableOptions, playOut(quickDuel({ seed: 5 })).tableOptions);
  const quiet = quickDuel({ seed: 5, table: tableWithMemo({}, memosJson.presets.find((preset) => preset.table.tempo === false)) });
  assert.equal(quiet.tableOptions.tempo, false);
  assert.equal(quiet.tableOptions.locations, false);
});

test("memo switches and house rules come from the rules' own table options; assists never", () => {
  assert.deepEqual(memoSwitches(definition).map((option) => option.id), ["tempo", "locations", "balancedMarket"]);
  const rules = memoHouseRules(definition);
  assert.ok(rules.includes("quota") && rules.includes("escalate"));
  assert.equal(rules.includes("care-package"), false);
});

test("a memo from outside is sanitised: unknown keys, rules and goals are dropped, text is trimmed", () => {
  const memo = sanitizeMemo({ id: "mine", title: "  My   memo  ", line: "x".repeat(400), table: { tempo: false, cardPool: ["a"], stakes: { doubling: true }, houseRules: ["quota", "care-package", "nope"] }, goal: "nope" }, definition);
  assert.deepEqual(memo, { id: "mine", title: "My memo", line: "x".repeat(140), table: { tempo: false, houseRules: ["quota"] } });
  assert.equal(sanitizeMemo({ title: "" }, definition), null);
  assert.equal(sanitizeMemo(["not", "a", "memo"], definition), null);
  assert.equal(sanitizeMemo({ title: "Goal", table: {}, goal: "win-within-6-rounds" }, definition).goal, "win-within-6-rounds");
});

test("the Memo of the Day is one preset: the day's memo, a stable goal, the same for everyone on a day", () => {
  const day = new Date(2026, 11, 13, 9);
  const later = new Date(2026, 11, 13, 22);
  assert.deepEqual(dailyMemo(day), dailyMemo(later));
  assert.equal(dailyMemo(day).title, memoOfTheDay(day).title);
  assert.ok(memosJson.dailyGoals.includes(dailyMemo(day).goal));
  const presets = presetsOn(day);
  assert.equal(presets.length, memosJson.presets.length);
  assert.equal(presets.filter((preset) => preset.daily).length, 1);
});

test("a memo's goal is judged by the scoring vocabulary and never changes the game", () => {
  const memo = memosJson.presets.find((preset) => preset.goal);
  const game = playOut(quickDuel({ seed: 7, table: tableWithMemo({}, memo) }));
  const verdict = judgeMemoGoal(memo, { events: game.events, winner: game.winner, rounds: game.round, players: game.players }, game.winner ?? 0);
  assert.equal(verdict.id, memo.goal);
  assert.equal(typeof verdict.passed, "boolean");
  assert.equal(judgeMemoGoal({ table: {} }, { events: [] }, 0), null);
});
