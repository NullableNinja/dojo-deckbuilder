// The Department Bulletin: one board per week for everyone, every Incident is a real table variant.
import test from "node:test";
import assert from "node:assert/strict";
import { bulletinFor, INCIDENTS, weekOf } from "../../app/home/bulletin.ts";
import { DAILY_EPOCH_DAY } from "../../app/today/daily-bout.ts";
import game from "../../content/dojo-game.json" with { type: "json" };
import experiments from "../../content/experimental/experiments.json" with { type: "json" };

const counts = { fighters: 41, problems: 6, rivalries: 10 };

test("the board changes on Monday and stays for the week", () => {
  const monday = DAILY_EPOCH_DAY + 1; // Nov 30, 2026 is a Monday
  const week = bulletinFor(monday, counts);
  for (let day = monday; day < monday + 7; day += 1) assert.deepEqual(bulletinFor(day, counts), week);
  assert.notDeepEqual(bulletinFor(monday + 7, counts).incident, week.incident);
  assert.equal(weekOf(monday) - weekOf(monday - 1), 1);
});

test("featured picks are in range and the two fighters differ", () => {
  for (let day = DAILY_EPOCH_DAY; day < DAILY_EPOCH_DAY + 400; day += 7) {
    const board = bulletinFor(day, counts);
    assert.ok(board.fighterIndex < 41 && board.opponentIndex < 41 && board.fighterIndex !== board.opponentIndex);
    assert.ok(board.problemIndex < 6 && board.rivalryIndex < 10);
  }
});

test("every Incident uses house rules and experiments the engine knows", () => {
  const variants = new Set(game.definition.tableOptions.find((option) => option.id === "houseRules").variants.map((variant) => variant.id));
  const modules = new Set(experiments.modules.map((module) => module.id));
  const unknown = (incident) => [...incident.table.houseRules.filter((rule) => !variants.has(rule)), ...(incident.table.experiments?.modules ?? []).filter((module) => !modules.has(module))];
  for (const incident of INCIDENTS) assert.deepEqual(unknown(incident), [], incident.id);
  assert.ok(INCIDENTS.some((incident) => incident.table.houseRules.length), "some Incident uses house rules, so the check read one");
  // No Incident uses an experiment today, so that half reads nothing on the shipped list: it is proved on a made-up one.
  assert.deepEqual(unknown({ table: { houseRules: [], experiments: { modules: ["no-such-module", [...modules][0]] } } }), ["no-such-module"], "an unknown experiment is caught");
});

test("every Incident table deals a real Quick Duel", async () => {
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  for (const incident of INCIDENTS) {
    const session = new EngineSession({ mode: "quick-duel", seed: 3, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], humanSeats: [0], rulesVersion: "t", table: incident.table, difficulty: "certified", event: { kind: "incident", id: incident.id } });
    assert.ok(session.game.players[0].hand.length > 0, incident.id);
  }
});

test("the featured Kata Problem draws from the set, the same one all week", async () => {
  const { KATA_POOL, KATA_SETS } = await import("../../app/learn/kata-catalog.ts");
  assert.equal(KATA_POOL.length, KATA_SETS.reduce((count, set) => count + set.problems.length, 0), "the pool holds every set");
  const pool = { ...counts, problems: KATA_POOL.length };
  const featured = (day) => KATA_POOL[bulletinFor(day, pool).problemIndex];
  const monday = DAILY_EPOCH_DAY + 1;
  for (let day = monday; day < monday + 7; day += 1) assert.equal(featured(day).id, featured(monday).id, "one problem per week, the same for everyone");
  const printings = new Set();
  for (let week = 0; week < 52; week += 1) printings.add(featured(monday + week * 7).edition);
  assert.deepEqual([...printings], ["second-printing"], "a year of Bulletins features the Second Printing set only");
});
