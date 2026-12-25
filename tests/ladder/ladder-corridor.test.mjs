// The Corporate Ladder's corridor (engine/ladder/corridor.mjs, content/ladder-dice.json): two seeded dice between floors,
// keep one; 1-2 heals 3 HP, 3-4 draws a corridor event (a gamble stop), 5-6 pays 4 Per Diem. Every die comes from the
// run's seed; gambles pay inside the run only; Auto keeps through the same calls a person's taps make.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CORRIDOR, GAMBLES, chooseCorridor, corridorDice, corridorFor, gambleDie, validateLadderDice } from "../../engine/ladder/corridor.mjs";
import { FIGHTERS } from "../../engine/ladder/kit.mjs";
import { newRun, passStop, readSavedRecord, stopsFor, currentStop, resolverOf } from "../../engine/ladder/run.mjs";
/** The day these runs start on: a run takes that day's Building Notice, so it is fixed, not the day the tests run. */
const RUN_DAY = "2026-12-14T12:00:00.000Z";
import { applyStep, decide, defaultOrders, stepWords } from "../../engine/ladder/orders.mjs";
import { applyRunEffects } from "../../engine/run/effects.mjs";

const dice = JSON.parse(readFileSync(new URL("../../content/ladder-dice.json", import.meta.url), "utf8"));
const fighter = FIGHTERS[0];
/** A fresh run standing on its first corridor, with HP and Per Diem set. */
function atCorridor(seed, { hp = 20, cash = 10, nth = 0 } = {}) {
  const run = newRun(fighter, seed, "2026-12-18T10:00:00.000Z");
  const stop = stopsFor(run).map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.kind === "corridor")[nth].index;
  return { ...run, stop, hp, cash };
}
/** A corridor whose two dice include a face paying `outcome` (searching seeds). */
function corridorWith(outcome, options) {
  for (let seed = 1; seed < 500; seed += 1) {
    const run = atCorridor(seed, options);
    const index = corridorFor(run).choices.findIndex((choice) => choice.outcome === outcome);
    if (index >= 0) return { run, index };
  }
  throw new Error(`no seed rolls ${outcome}`);
}

test("the data: every face pays exactly one outcome, gambles keep to their limits, nothing pays Merit", () => {
  assert.deepEqual(validateLadderDice(), []);
  assert.deepEqual(CORRIDOR.outcomes.map((outcome) => [outcome.id, outcome.faces]), [["heal", [1, 2]], ["event", [3, 4]], ["cash", [5, 6]]]);
  assert.deepEqual(CORRIDOR.outcomes.find((outcome) => outcome.id === "heal").effects, [{ kind: "hp", amount: 3 }]);
  assert.deepEqual(CORRIDOR.outcomes.find((outcome) => outcome.id === "cash").effects, [{ kind: "cash", amount: 4 }]);
  assert.equal(GAMBLES.length, 8);
  for (const gamble of GAMBLES) {
    assert.ok(gamble.target >= 3 && gamble.target <= 5, gamble.id);
    const [[kind, amount]] = Object.entries(gamble.cost);
    assert.ok(["hp", "cash"].includes(kind) && amount >= 1 && amount <= 6, gamble.id);
    for (const effect of gamble.payout) assert.ok(["cash", "hp", "removeCurse", "rerolls"].includes(effect.kind), `${gamble.id} pays ${effect.kind}`);
  }
  assert.doesNotMatch(JSON.stringify(dice), /"kind":"[^"]*merit/i, "no effect pays Merit");
});

test("the data check catches a bad target, a cost over 6, a Merit payout and a face paying twice", () => {
  const bad = structuredClone(dice);
  bad.gamblePrompts[0].target = 6;
  bad.gamblePrompts[1].cost = { hp: 7 };
  bad.gamblePrompts[2].payout = [{ kind: "merit", amount: 50 }];
  bad.corridor.outcomes[0].faces = [1, 2, 3];
  const problems = validateLadderDice(bad).join(" ");
  assert.match(problems, /target must be 3 to 5/);
  assert.match(problems, /cost must be 1 to 6/);
  assert.match(problems, /not a run payout/);
  assert.match(problems, /face 3 must pay exactly one outcome/);
});

test("a corridor closes every half floor, between it and the floor above, keyed on its own draw", () => {
  const run = newRun(fighter, 7, RUN_DAY);
  const stops = stopsFor(run);
  const corridors = stops.map((stop, index) => ({ stop, index })).filter(({ stop }) => stop.kind === "corridor");
  assert.equal(corridors.length, 6);
  for (const { stop, index } of corridors) {
    assert.equal(resolverOf(stop.kind), "keep-one");
    assert.equal(stop.segment, "half");
    assert.equal(stops[index + 1].segment, "floor");
    assert.equal(stops[index + 1].floor, stop.floor, "the corridor counts as the floor it leads to");
  }
  assert.equal(new Set(stops.map((stop) => stop.step)).size, stops.length, "every stop keeps its own draw");
});

test("the dice are seeded: the same run and stop always roll the same two faces, in range", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    const run = atCorridor(seed);
    const faces = corridorDice(run);
    assert.deepEqual(faces, corridorDice(structuredClone(run)));
    assert.equal(faces.length, 2);
    for (const face of faces) { assert.ok(face >= 1 && face <= 6); seen.add(face); }
  }
  assert.equal(seen.size, 6, "every face turns up");
});

test("keeping 1-2 heals 3 HP (never past Max HP) and moves on with a notice naming the die", () => {
  const { run, index } = corridorWith("heal", { hp: 10 });
  const after = chooseCorridor(run, index);
  assert.equal(after.hp, 13);
  assert.equal(after.stop, run.stop + 1);
  assert.equal(after.notice.die, corridorFor(run).choices[index].face);
  assert.match(after.notice.text, /\+3 HP/);
  assert.equal(chooseCorridor({ ...run, hp: run.maxHp - 1 }, index).hp, run.maxHp);
});

test("keeping 5-6 pays 4 Per Diem, and only Per Diem", () => {
  const { run, index } = corridorWith("cash", { cash: 2 });
  const after = chooseCorridor(run, index);
  assert.equal(after.cash, 6);
  assert.equal(after.hp, run.hp);
  assert.equal(after.merit, undefined);
});

test("keeping 3-4 draws a corridor event: a gamble, with a free walk away", () => {
  const { run, index } = corridorWith("event");
  const drawn = chooseCorridor(run, index);
  assert.equal(drawn.stop, run.stop, "the run stays for the event");
  const event = corridorFor(drawn);
  assert.equal(event.phase, "gamble");
  assert.ok(GAMBLES.some((gamble) => gamble.id === event.gamble.id));
  assert.deepEqual(drawn.gambles, [event.gamble.id]);
  const walked = chooseCorridor(drawn, 1);
  assert.equal(walked.stop, run.stop + 1);
  assert.equal(walked.hp, run.hp);
  assert.equal(walked.cash, run.cash);
  assert.equal(walked.corridor, undefined);
});

test("rolling a gamble pays its cost and wins exactly when the seeded die makes its target", () => {
  let wins = 0, losses = 0;
  for (let seed = 1; seed < 400 && (wins < 3 || losses < 3); seed += 1) {
    const run = atCorridor(seed, { hp: 25, cash: 10 });
    const index = corridorFor(run).choices.findIndex((choice) => choice.outcome === "event");
    if (index < 0) continue;
    const drawn = chooseCorridor(run, index);
    const gamble = GAMBLES.find((entry) => entry.id === drawn.corridor.gamble);
    const face = gambleDie(drawn);
    assert.equal(face, gambleDie(structuredClone(drawn)), "the gamble's die is seeded");
    const after = chooseCorridor(drawn, 0);
    const paid = applyRunEffects(drawn, Object.entries(gamble.cost).map(([kind, amount]) => ({ kind, amount: -amount })));
    const expected = face >= gamble.target ? applyRunEffects(paid, gamble.payout) : paid;
    assert.equal(after.hp, expected.hp);
    assert.equal(after.cash, expected.cash);
    assert.equal(after.rerolls, expected.rerolls);
    assert.equal(after.notice.die, face);
    if (face >= gamble.target) wins += 1; else losses += 1;
  }
  assert.ok(wins >= 3 && losses >= 3, `saw ${wins} wins and ${losses} losses`);
});

test("a gamble it cannot pay for cannot be rolled; walking away still works", () => {
  for (let seed = 1; seed < 400; seed += 1) {
    const run = atCorridor(seed, { hp: 1, cash: 0 });
    const index = corridorFor(run).choices.findIndex((choice) => choice.outcome === "event");
    if (index < 0) continue;
    const drawn = chooseCorridor(run, index);
    const roll = corridorFor(drawn).choices[0];
    assert.equal(roll.disabled, true);
    assert.equal(chooseCorridor(drawn, 0), drawn, "a disabled roll changes nothing");
    assert.equal(chooseCorridor(drawn, 1).stop, run.stop + 1);
    return;
  }
  assert.fail("no seed drew a corridor event");
});

test("removeCurse lifts what the next bout and boss hold against you, and keeps what helps", () => {
  const kit = { hp: 10, maxHp: 20, edges: { next: { you: { focus: 2, hp: -3 }, them: { hp: 4, focus: -1 } }, boss: { them: { focus: 1 } } } };
  assert.deepEqual(applyRunEffects(kit, [{ kind: "removeCurse" }]).edges, { next: { you: { focus: 2 }, them: { focus: -1 } } });
});

test("a gamble is never dealt twice in a run while others are left", () => {
  let run = atCorridor(11);
  const met = new Set();
  for (let round = 0; round < GAMBLES.length; round += 1) {
    const next = { ...run, gambles: [...met] };
    const index = corridorFor(next).choices.findIndex((choice) => choice.outcome === "event");
    if (index < 0) { run = { ...run, seed: run.seed + 1 }; round -= 1; continue; }
    const id = chooseCorridor(next, index).corridor.gamble;
    assert.ok(!met.has(id), `${id} dealt again`);
    met.add(id);
  }
  assert.equal(met.size, GAMBLES.length);
});

test("Auto keeps through the same calls a person's taps make, and its pick is the best by its orders", () => {
  const orders = defaultOrders();
  for (let seed = 1; seed <= 40; seed += 1) {
    let run = atCorridor(seed, { hp: 24, cash: 4 });
    const at = run.stop;
    for (let guard = 0; guard < 3 && run.stop === at; guard += 1) {
      const step = decide(run, orders, { handFloor: 9 });
      assert.equal(step.kind, "corridor", `seed ${seed}: ${JSON.stringify(step)}`);
      assert.ok(stepWords(run, step).length > 0);
      const next = applyStep(run, step);
      assert.deepEqual(next, chooseCorridor(run, step.index));
      run = next;
    }
    assert.equal(run.stop, at + 1, `seed ${seed}: Auto finished the corridor`);
  }
  const { run } = corridorWith("cash", { hp: 24, cash: 0 });
  const healOrCash = corridorFor(run).choices;
  const step = decide(run, orders, { handFloor: 9 });
  if (healOrCash.every((choice) => choice.outcome !== "event")) assert.equal(healOrCash[step.index].outcome, "cash", "at full health, Per Diem beats a heal");
});

test("the corridor is only open on a corridor, and passing it is not a way round it", () => {
  const run = newRun(fighter, 3, RUN_DAY);
  assert.equal(corridorFor(run), null);
  assert.equal(chooseCorridor(run, 0), run);
  const at = atCorridor(3);
  assert.equal(currentStop(at).kind, "corridor");
  assert.equal(passStop(at), at);
});

test("a plan-3 run in progress is never resumed against the corridor walk (plan 4); its career record stays", () => {
  const current = { ...newRun(fighter, 7, "2026-12-18T10:00:00.000Z"), stop: 18 };
  assert.equal(current.plan, 4, "a new run records the plan with the corridor");
  const best = { floors: 3, runsWon: 1 };
  // Plan 3's stop 18 was Floor 2's lucky find; on the plan-4 walk it is a bout already fought. It must not resume.
  const old = readSavedRecord({ run: { ...current, plan: 3 }, best });
  assert.equal(old.run, null, "the plan-3 run in progress is set aside");
  assert.equal(old.best.floors, 3, "the career record is kept");
  assert.equal(old.best.runsWon, 1);
  assert.equal(readSavedRecord({ run: { ...current, plan: 3, status: "won" }, best }).run?.status, "won", "a finished plan-3 run still reads back");
  assert.equal(readSavedRecord({ run: current, best }).run?.stop, 18, "a plan-4 run resumes where it was");
});
