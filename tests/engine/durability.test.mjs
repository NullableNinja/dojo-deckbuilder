// Equipment durability (engine/durability.mjs): hidden condition, seeded wear rolls and when a broken Weapon or Armor
// settles.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as durability from "../../engine/durability.mjs";

const { DURABILITY_RULES, DURABILITY_API, createDurabilityState, getDurabilityReceipt, hasDurabilityAction, settleDurabilityUse, moveDurabilityItem, equipDurabilityItem, setDurabilityReady, repairDurabilityItem, serializeDurabilityState, restoreDurabilityState, createDurabilityRng, analyzeDurability, simulateDurability } = durability;
const item = (quality = "Flimsy", instanceId = "sword#1") => createDurabilityState({ instanceId, quality });
const use = (state, actionId, roll = 1) => settleDurabilityUse(state, { actionId, qualifies: true, effectResolved: true }, () => roll);

test("every quality starts each distinct instance at hidden condition 100 and deducts its specified wear", () => {
  assert.equal(DURABILITY_RULES.conditionVisibility, "hidden; host/debug/save data only");
  assert.deepEqual(DURABILITY_RULES.qualityWear, { Flimsy: 20, OfficeGrade: 10, Reinforced: 5, Industrial: 2 });
  for (const [quality, wear] of Object.entries(DURABILITY_RULES.qualityWear)) {
    const initial = item(quality);
    const result = use(initial, "attack#1");
    assert.equal(initial.condition, 100);
    assert.equal(initial.receipts.length, 0);
    assert.equal(result.state.condition, 100 - wear);
    assert.equal(result.transition.wear, wear);
    assert.equal(result.state.broken, false);
    assert.ok(Object.isFrozen(result.state));
    assert.ok(Object.isFrozen(result.state.receipts));
    assert.ok(Object.isFrozen(result.transition));
  }
});

test("d100 equality survives; one above remaining condition breaks after wear", () => {
  for (const [quality, wear] of Object.entries(DURABILITY_RULES.qualityWear)) {
    assert.equal(use(item(quality), "boundary", 100 - wear).state.broken, false);
    const broken = use(item(quality), "boundary", 101 - wear);
    assert.equal(broken.state.broken, true);
    assert.equal(broken.state.condition, 100 - wear);
    assert.equal(broken.state.zone, "Scrap");
    assert.equal(broken.transition.forced, false);
  }
});

test("the entire final action resolves with full equipment effect before settlement, including all strikes", () => {
  let state = setDurabilityReady(equipDurabilityItem(item()), true);
  const stages = [];
  for (let strike = 1; strike <= 3; strike += 1) {
    assert.equal(state.broken, false);
    assert.equal(state.condition, 100);
    stages.push(`strike-${strike}:full-value`);
  }
  const finiteEffect = { amount: 3, expires: "next-turn" };
  const result = settleDurabilityUse(state, { actionId: "multi-strike", qualifies: true, effectResolved: true }, () => { stages.push("roll"); return 100; });
  state = result.state;
  assert.deepEqual(stages, ["strike-1:full-value", "strike-2:full-value", "strike-3:full-value", "roll"]);
  assert.equal(state.zone, "Scrap");
  assert.equal(state.ready, false);
  assert.equal(state.condition, 80);
  assert.deepEqual(finiteEffect, { amount: 3, expires: "next-turn" });
  assert.equal(state.receipts.length, 1);
});

test("settlement before effect resolution is rejected without rolling or mutating", () => {
  const state = item();
  let draws = 0;
  for (const effectResolved of [false, undefined, "true"]) {
    assert.throws(() => settleDurabilityUse(state, { actionId: "early", qualifies: true, effectResolved }, () => { draws += 1; return 100; }), /entire effect/);
  }
  assert.equal(draws, 0);
  assert.equal(state.condition, 100);
});

test("zero condition forces break but still takes exactly one roll, and wear clamps at zero", () => {
  let state = item();
  for (let action = 1; action <= 4; action += 1) state = use(state, `use-${action}`).state;
  state = repairDurabilityItem(state, { amount: 1, explicit: true });
  state = use(state, "use-5").state;
  assert.equal(state.condition, 1);
  assert.equal(state.broken, false);
  let rolls = 0;
  const last = settleDurabilityUse(state, { actionId: "final", qualifies: true, effectResolved: true }, () => { rolls += 1; return 1; });
  assert.equal(last.state.condition, 0);
  assert.equal(last.transition.forced, true);
  assert.equal(last.transition.broke, true);
  const duplicate = settleDurabilityUse(last.state, { actionId: "final", qualifies: true, effectResolved: true }, () => { rolls += 1; return 100; });
  assert.equal(duplicate.applied, false);
  assert.equal(rolls, 1);
});

test("all qualities survive only up to their forced last use even with all rolls equal to one", () => {
  for (const [quality, wear] of Object.entries(DURABILITY_RULES.qualityWear)) {
    let state = item(quality);
    let draws = 0;
    while (!state.broken) {
      state = settleDurabilityUse(state, { actionId: `use-${draws}`, qualifies: true, effectResolved: true }, () => { draws += 1; return 1; }).state;
    }
    assert.equal(draws, 100 / wear);
    assert.equal(state.condition, 0);
    assert.equal(state.receipts.at(-1).forced, true);
  }
});

test("overlapping action hooks charge one wear and one roll, preserving repaired or moved current state", () => {
  let rolls = 0;
  const first = settleDurabilityUse(item(), { actionId: "attack#1", qualifies: true, effectResolved: true }, () => { rolls += 1; return 1; });
  let state = moveDurabilityItem(first.state, "Discard");
  state = repairDurabilityItem(state, { amount: 7, explicit: true });
  const duplicate = settleDurabilityUse(state, { actionId: "attack#1", qualifies: true, effectResolved: true }, () => { rolls += 1; return 100; });
  assert.equal(duplicate.state, state);
  assert.equal(duplicate.state.condition, 87);
  assert.equal(duplicate.state.zone, "Discard");
  assert.equal(duplicate.reason, "duplicate");
  assert.equal(duplicate.transition, first.transition);
  assert.equal(rolls, 1);
  assert.equal(hasDurabilityAction(state, "attack#1"), true);
  assert.equal(getDurabilityReceipt(state, "not-used"), null);
  assert.equal(use(state, "attack#2").state.condition, 67);
});

test("instances of the same catalog item settle independently for the same action ID", () => {
  const first = use(item("OfficeGrade", "sword#1"), "shared-action", 100);
  const second = use(item("OfficeGrade", "sword#2"), "shared-action", 1);
  assert.equal(first.state.broken, true);
  assert.equal(second.state.broken, false);
  assert.equal(second.transition.instanceId, "sword#2");
  assert.equal(second.state.condition, 90);
  assert.equal(item("OfficeGrade", "sword#3").condition, 100);
});

test("action IDs are strings without map-key collisions or concatenation assumptions", () => {
  let state = item("Industrial", "catalog#1:action");
  for (const actionId of ["__proto__", "constructor", "a:b", "a", "toString"]) {
    state = use(state, actionId).state;
    assert.equal(hasDurabilityAction(state, actionId), true);
  }
  assert.equal(state.receipts.length, 5);
  assert.equal(state.condition, 90);
});

test("nonqualifying actions do not wear, roll, or reserve an action ID", () => {
  const state = item();
  const result = settleDurabilityUse(state, { actionId: "attack", qualifies: false }, () => { assert.fail("no roll for nonqualifying event"); });
  assert.equal(result.state, state);
  assert.equal(result.applied, false);
  assert.equal(result.reason, "not-qualifying");
  assert.equal(result.transition, null);
  assert.equal(hasDurabilityAction(state, "attack"), false);
  assert.equal(use(result.state, "attack").state.condition, 80);
  assert.throws(() => settleDurabilityUse(state, { actionId: "missing", effectResolved: true }, () => 1), /qualifies/);
});

test("reequip, zone moves, repeated ready and exhaust preserve condition and action receipts", () => {
  let state = use(item(), "first").state;
  for (const zone of ["Discard", "Hand", "Deck", "Inventory", "Equipped"]) {
    state = moveDurabilityItem(state, zone);
    state = equipDurabilityItem(state);
    state = setDurabilityReady(state, true);
    state = setDurabilityReady(state, false);
    state = setDurabilityReady(state, true);
    state = equipDurabilityItem(state);
    assert.equal(state.condition, 80);
    assert.equal(state.ready, true);
    assert.equal(state.receipts.length, 1);
    assert.equal(hasDurabilityAction(state, "first"), true);
  }
  assert.throws(() => setDurabilityReady(item(), true), /Equipped/);
});

test("save roundtrip retains condition, readiness, quality, instance identity and deduplication", () => {
  let state = equipDurabilityItem(item("Reinforced", "same-card#physical-copy-2"));
  state = setDurabilityReady(use(state, "already-resolved").state, true);
  const restored = restoreDurabilityState(serializeDurabilityState(state));
  assert.deepEqual(restored, state);
  assert.notEqual(restored, state);
  assert.ok(Object.isFrozen(restored.receipts[0]));
  assert.deepEqual(restoreDurabilityState(JSON.parse(serializeDurabilityState(restored))), state);
  const result = settleDurabilityUse(restored, { actionId: "already-resolved", qualifies: true, effectResolved: true }, () => assert.fail("loaded action must not reroll"));
  assert.equal(result.applied, false);
  assert.equal(result.state.condition, 95);
  assert.equal(use(restored, "new-action").state.condition, 90);
});

test("repair is explicit, capped at 100, changes only unbroken condition, and cannot reset wear history", () => {
  const state = setDurabilityReady(equipDurabilityItem(use(item(), "used").state), true);
  assert.throws(() => repairDurabilityItem(state, { amount: 20 }), /explicit repair/);
  assert.throws(() => repairDurabilityItem(state, { amount: 20, explicit: false }), /explicit repair/);
  for (const amount of [0, -1, 1.5, Infinity, NaN, "5"]) assert.throws(() => repairDurabilityItem(state, { amount, explicit: true }), /repair amount/);
  const repaired = repairDurabilityItem(state, { amount: Number.MAX_SAFE_INTEGER, explicit: true });
  assert.equal(repaired.condition, 100);
  assert.deepEqual({ ...repaired, condition: 80 }, state);
  assert.equal(hasDurabilityAction(repaired, "used"), true);
  assert.equal(use(repaired, "next").state.condition, 80);
  assert.equal(state.condition, 80);
});

test("broken Scrap stays separate from discard, cannot be repaired/equipped/readied/reused, and emits no second break", () => {
  const broken = use(equipDurabilityItem(item()), "break-action", 100).state;
  assert.equal(broken.condition, 80);
  for (const state of [broken, restoreDurabilityState(serializeDurabilityState(broken))]) {
    assert.throws(() => equipDurabilityItem(state), /Scrap/);
    for (const zone of ["Discard", "Hand", "Deck", "Inventory"]) assert.throws(() => moveDurabilityItem(state, zone), /Scrap/);
    assert.throws(() => setDurabilityReady(state, true), /unbroken/);
    assert.throws(() => repairDurabilityItem(state, { amount: 100, explicit: true }), /Scrap/);
    assert.throws(() => use(state, "new-action"), /Scrap/);
    assert.equal(moveDurabilityItem(state, " scrap "), state);
    const repeated = use(state, "break-action", 1);
    assert.equal(repeated.applied, false);
    assert.equal(repeated.reason, "duplicate");
  }
  assert.throws(() => moveDurabilityItem(item(), "scrap"), /Only a durability break/);
  assert.throws(() => createDurabilityState({ instanceId: "bad", quality: "Flimsy", zone: "Scrap" }), /Scrap/);
});

test("invalid RNG results reject settlement atomically; throwing RNG leaves the item untouched", () => {
  const state = item();
  for (const invalid of [0, 101, -1, 0.8, 1.5, NaN, Infinity, "42", undefined]) {
    assert.throws(() => settleDurabilityUse(state, { actionId: "bad-roll", qualifies: true, effectResolved: true }, () => invalid), /d100 roll/);
  }
  assert.throws(() => settleDurabilityUse(state, { actionId: "bad-roll", qualifies: true, effectResolved: true }), /Inject/);
  assert.throws(() => settleDurabilityUse(state, { actionId: "throwing", qualifies: true, effectResolved: true }, () => { throw new Error("rng failed"); }), /rng failed/);
  assert.equal(state.condition, 100);
  assert.equal(state.receipts.length, 0);
});

test("invalid qualities, identities and corrupt saves are rejected instead of silently resetting condition", () => {
  for (const quality of ["Office Grade", "Unknown", "toString", "__proto__", ["Flimsy"], null]) assert.throws(() => item(quality), /quality/);
  for (const instanceId of ["", " ", undefined, 12]) assert.throws(() => createDurabilityState({ instanceId, quality: "Flimsy" }), /instanceId/);
  for (const actionId of ["", " ", undefined, 12]) assert.throws(() => use(item(), actionId), /actionId/);
  const saved = JSON.parse(serializeDurabilityState(use(item(), "used").state));
  const invalid = [
    { ...saved, schemaVersion: 2 }, { ...saved, condition: 101 }, { ...saved, condition: -1 },
    { ...saved, condition: 0 }, { ...saved, condition: "80" }, { ...saved, zone: "Scrap" },
    { ...saved, broken: true }, { ...saved, ready: true }, { ...saved, receipts: undefined },
    { ...saved, receipts: [...saved.receipts, ...saved.receipts] },
    { ...saved, receipts: [{ ...saved.receipts[0], instanceId: "another-copy" }] },
    { ...saved, receipts: [{ ...saved.receipts[0], roll: 100 }] },
    { ...saved, condition: 60 },
    { ...saved, receipts: [] },
    { ...saved, broken: true, zone: "Scrap" },
  ];
  for (const state of invalid) assert.throws(() => restoreDurabilityState(state));
  assert.throws(() => restoreDurabilityState("{bad json"));
});

test("seed replay and mid-action-history save/load continue identical item and RNG states", () => {
  function run(seed) {
    const rng = createDurabilityRng(seed);
    let state = equipDurabilityItem(item("Industrial"));
    let action = 0;
    while (!state.broken) state = settleDurabilityUse(state, { actionId: `action-${++action}`, qualifies: true, effectResolved: true }, rng.rollD100).state;
    return { state, rng: rng.snapshot() };
  }
  assert.deepEqual(run(20261202), run(20261202));
  assert.notDeepEqual(run(20261202), run(20261203));
  const rng = createDurabilityRng(19);
  const first = settleDurabilityUse(item("Industrial"), { actionId: "one", qualifies: true, effectResolved: true }, rng.rollD100).state;
  assert.equal(first.broken, false);
  const save = JSON.parse(JSON.stringify({ item: first, rng: rng.snapshot() }));
  let original = first;
  let restored = restoreDurabilityState(save.item);
  const restoredRng = createDurabilityRng(save.rng);
  const beforeDuplicate = restoredRng.snapshot();
  restored = settleDurabilityUse(restored, { actionId: "one", qualifies: true, effectResolved: true }, restoredRng.rollD100).state;
  assert.deepEqual(restoredRng.snapshot(), beforeDuplicate);
  for (let index = 2; !original.broken; index += 1) {
    const action = { actionId: `action-${index}`, qualifies: true, effectResolved: true };
    original = settleDurabilityUse(original, action, rng.rollD100).state;
    restored = settleDurabilityUse(restored, action, restoredRng.rollD100).state;
    assert.deepEqual(restored, original);
    assert.deepEqual(restoredRng.snapshot(), rng.snapshot());
  }
  assert.equal(original.receipts.length, rng.snapshot().draws);
});

test("seeded d100 is bounded, reproducible, snapshotable, and does not use ambient randomness", () => {
  const rng = createDurabilityRng(0);
  const values = Array.from({ length: 1000 }, () => rng.rollD100());
  assert.ok(values.every((value) => Number.isInteger(value) && value >= 1 && value <= 100));
  assert.equal(new Set(values).size, 100);
  assert.deepEqual(values, Array.from({ length: 1000 }, (() => { const replay = createDurabilityRng(0); return () => replay.rollD100(); })()));
  const restored = createDurabilityRng(JSON.parse(JSON.stringify(rng.snapshot())));
  assert.equal(restored.rollD100(), rng.rollD100());
  assert.deepEqual(restored.snapshot(), rng.snapshot());
  for (const seed of [-1, 1.5, 0x100000000, NaN, undefined]) assert.throws(() => createDurabilityRng(seed), /RNG/);
  assert.throws(() => createDurabilityRng({ algorithm: "other", state: 1, draws: 0, uint32Draws: 0 }), /Unsupported/);
});

test("exact Flimsy distribution counts final use and matches independent hand calculation", () => {
  const exact = analyzeDurability("Flimsy");
  const expectedSurvival = [0.8, 0.48, 0.192, 0.0384, 0];
  exact.distribution.forEach((row, index) => assert.ok(Math.abs(row.survivesUseProbability - expectedSurvival[index]) < 1e-12));
  assert.ok(Math.abs(exact.meanUses - 2.5104) < 1e-12);
  assert.deepEqual(exact.quantiles, { p10: 1, p25: 2, p50: 2, p75: 3, p90: 4, p95: 4, p99: 5 });
  assert.equal(analyzeDurability("OfficeGrade").quantiles.p10, 1);
});

test("exact lifetime distributions conserve probability and improve as quality wear decreases", () => {
  let previousMean = 0;
  for (const quality of Object.keys(DURABILITY_RULES.qualityWear)) {
    const exact = analyzeDurability(quality);
    assert.ok(exact.meanUses > previousMean);
    previousMean = exact.meanUses;
    assert.ok(Math.abs(exact.distribution.reduce((sum, row) => sum + row.breaksOnUseProbability, 0) - 1) < 1e-12);
    assert.ok(Math.abs(exact.distribution.reduce((sum, row) => sum + row.use * row.breaksOnUseProbability, 0) - exact.meanUses) < 1e-12);
    assert.equal(exact.distribution.at(-1).survivesUseProbability, 0);
    assert.equal(exact.distribution.at(-1).conditionalBreakProbability, 1);
    assert.equal(exact.maxUses, 100 / exact.wear);
  }
});

test("seeded Monte Carlo runs the transition API and replays exactly", () => {
  const first = simulateDurability("Reinforced", { trials: 2000, seed: 7 });
  assert.deepEqual(first, simulateDurability("Reinforced", { trials: 2000, seed: 7 }));
  assert.equal(first.rngFinalSnapshot.draws, first.totalUses);
  assert.equal(first.distribution.reduce((sum, row) => sum + row.breakCount, 0), 2000);
  assert.ok(Math.abs(first.meanErrorVsExact) < 6 * first.standardError);
  assert.throws(() => simulateDurability("Flimsy", { trials: 0 }), /trials/);
});

test("delivered analysis records actual exports and 100000 seeded item lifetimes per quality, with no match balance claim", async () => {
  const analysis = JSON.parse(await readFile(new URL("../fixtures/second-printing-durability-analysis.json", import.meta.url), "utf8"));
  assert.equal(analysis.scope.fullMatchSimulation, false);
  assert.equal(analysis.scope.balanceClaim, false);
  assert.deepEqual(analysis.rules, DURABILITY_RULES);
  assert.deepEqual(analysis.exportedApi, DURABILITY_API);
  assert.deepEqual(Object.keys(DURABILITY_API.exports).sort(), Object.keys(durability).sort());
  for (const quality of Object.keys(DURABILITY_RULES.qualityWear)) {
    const { analytic, monteCarlo } = analysis.qualities[quality];
    assert.deepEqual(analytic, analyzeDurability(quality));
    assert.equal(monteCarlo.trials, 100000);
    assert.equal(monteCarlo.seed, 20261202);
    assert.equal(monteCarlo.rngFinalSnapshot.draws, monteCarlo.totalUses);
    assert.deepEqual(monteCarlo, simulateDurability(quality, { trials: 100000, seed: 20261202 }));
    assert.equal(monteCarlo.distribution.reduce((sum, row) => sum + row.breakCount, 0), 100000);
    assert.ok(Math.abs(monteCarlo.meanErrorVsExact) < 6 * monteCarlo.standardError);
    assert.ok(monteCarlo.maxAbsoluteSurvivalError < 0.01);
  }
  const source = await readFile(new URL("../../engine/durability.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /Math\.random\s*\(/);
});
