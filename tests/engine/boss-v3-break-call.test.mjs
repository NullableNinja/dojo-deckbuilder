// The coach's call between Boss Blitz stages (engine/bosses/v3/break-call.mjs): offered only with a fighter knocked
// out, it recommends the call with more effective HP, and each call does what its label says. Then a real ladder: the
// call waits as a pending choice before the next stage, Auto takes the recommendation, and the run replays.
import assert from "node:assert/strict";
import test from "node:test";
import { BREAK_CALL, breakCallChoice, resolveBreakCall } from "../../engine/bosses/v3/break-call.mjs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { Rng } from "../../engine/rng.mjs";
import { drawLadderV3 } from "../../engine/bosses/v3/content.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";

const PATCH = { hp: 20, othersHeal: 10, bodyWorth: 10, prompt: "Between stages: the coach's call.", teamBreakLabel: "Team break: everyone heals {heal}", patchLabel: "Patch up {name}: back in at {hp} HP, everyone else heals {others}", teamBreakWhy: "Topped up together.", patchWhy: "One more fighter." };
const fighter = (name, hp, knockedOut = false) => ({ character: { name, catalogId: `id-${name}` }, hp, maxHp: 25, knockedOut });
/** A player whose active fighter is roster[active]: the player's own hp is the active fighter's. */
const player = (roster, active) => ({ id: 0, roster, activeIndex: active, hp: roster[active].hp, maxHp: 25, character: roster[active].character });

test("no call without a patch on the encounter, or with nobody knocked out", () => {
  assert.equal(breakCallChoice(player([fighter("A", 5, true), fighter("B", 10)], 1), { heal: 25, patch: null }), null);
  assert.equal(breakCallChoice(player([fighter("A", 5), fighter("B", 10)], 1), { heal: 25, patch: PATCH }), null);
});

test("with one fighter left, Patch up is recommended: a second fighter outweighs the extra heal", () => {
  const call = breakCallChoice(player([fighter("A", 0, true), fighter("B", 4), fighter("C", 0, true)], 1), { heal: 25, patch: PATCH });
  assert.equal(call.kind, BREAK_CALL);
  assert.deepEqual(call.options.map((option) => option.id), ["team-break", "patch:0", "patch:2"]);
  assert.equal(call.recommended, "patch:0");
  assert.equal(call.options.find((option) => option.recommended).why, "One more fighter.");
  assert.equal(call.options[1].label, "Patch up A: back in at 20 HP, everyone else heals 10");
});

test("with two fighters hurt and one down, Team break is recommended when it heals more than the patch adds", () => {
  const generous = { ...PATCH, hp: 5, othersHeal: 0, bodyWorth: 0 };
  const call = breakCallChoice(player([fighter("A", 0, true), fighter("B", 2), fighter("C", 2)], 1), { heal: 25, patch: generous });
  assert.equal(call.recommended, "team-break");
  assert.equal(call.options[0].label, "Team break: everyone heals 25");
});

test("the recommendation counts a patched fighter at its own max HP, never past it", () => {
  // Team break heals B (2 → 22): 22 + body 10 = 32. Patch up A, max 8: B heals 0 → 2 + 10, A back at 8 + 10 = 30, so
  // Team break; counting A at the uncapped 20 (2 + 10 + 20 + 10 = 42) would wrongly pick Patch up.
  const terms = { heal: 20, patch: { ...PATCH, hp: 20, othersHeal: 0, bodyWorth: 10 } };
  const lowMax = { ...fighter("A", 0, true), maxHp: 8 };
  const call = breakCallChoice(player([lowMax, fighter("B", 2)], 1), terms);
  assert.equal(call.recommended, "team-break");
  const event = resolveBreakCall(player([{ ...lowMax }, fighter("B", 2)], 1), call, "patch:0", terms);
  assert.equal(event.hp, 8, "and the patch itself stops at max HP");
});

test("each call does what its label says", () => {
  const terms = { heal: 25, patch: PATCH };
  const patched = player([fighter("A", 0, true), fighter("B", 4), fighter("C", 12)], 1);
  const event = resolveBreakCall(patched, breakCallChoice(patched, terms), "patch:0", terms);
  assert.equal(event.type, "boss-stage-patch");
  assert.deepEqual([patched.roster[0].knockedOut, patched.roster[0].hp, patched.hp, patched.roster[2].hp], [false, 20, 14, 22]);
  const rested = player([fighter("A", 0, true), fighter("B", 4), fighter("C", 12)], 1);
  const heal = resolveBreakCall(rested, breakCallChoice(rested, terms), "team-break", terms);
  assert.equal(heal.type, "boss-stage-heal");
  assert.deepEqual([rested.roster[0].knockedOut, rested.hp, rested.roster[2].hp], [true, 25, 25]);
  assert.equal(resolveBreakCall(rested, breakCallChoice(rested, terms), "patch:9", terms), null, "an option the call did not offer");
});

test("on a real ladder the call waits before the next stage, Auto takes the recommendation, and the run replays", async () => {
  const data = await loadSecondPrintingGameData();
  const fragile = data.cards.filter((card) => card.cardType === "Character").sort((left, right) => Number(left.stats.DEF) - Number(right.stats.DEF)).slice(0, 3).map((card) => card.catalogId);
  const policy = policyFor({ level: "master" });
  const play = (seed) => {
    const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: drawLadderV3(new Rng(seed)), rosters: [fragile] });
    game.run({ policy, maxSteps: 150000 });
    return game;
  };
  const games = Array.from({ length: 24 }, (_, index) => play(index + 1));
  const called = games.find((game) => game.decisions.some((decision) => decision.pendingKind === BREAK_CALL));
  assert.ok(called, "a fragile team loses a fighter and gets the call on some ladder");
  const choice = called.decisions.find((decision) => decision.pendingKind === BREAK_CALL).choice.optionId;
  const answered = called.events.find((event) => event.type === "boss-stage-patch" || (event.type === "boss-stage-heal" && event.call));
  assert.ok(answered, "the call's result is in the fight log");
  assert.equal(answered.type === "boss-stage-patch" ? "patch" : "team-break", choice.startsWith("patch:") ? "patch" : "team-break");
  const again = play(called.seed);
  assert.deepEqual(again.decisions, called.decisions, "same seed, same calls, same run");
});
