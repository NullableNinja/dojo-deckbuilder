// The Card Forge's five-step flow (app/forge/forge-flow.ts): the steps, a new card's fresh name and fitting picture, what a
// change of type or zone does while the Forge still owns the name and the picture, the Effect step's lists, the price
// chips, where Finish sends the card (the Market by default), and the spotlight hooks the Forge's how-to will light.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { customCardProblems } from "../../engine/custom-cards.mjs";
import { cleanDesign, effectsFor, FORGE_KINDS, FORGE_MENU, specOf } from "../../app/forge/card-forge.ts";
import { effectChoices, effectSide, finishChecklist, finishPlan, fittingScene, FORGE_STEPS, freshName, isForgeStep, newDesign, NO_AUTO, ALL_AUTO, priceStep, recipeDesign, RECIPES, stepBeside, stepNumber, stepSummary, withChange } from "../../app/forge/forge-flow.ts";
import { emptyBinder, saveDesign } from "../../app/forge/forge-binder.ts";

/** A small seeded generator (mulberry32), so every run of these tests draws the same names. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const random = seededRandom(7);
const binderWith = (count) => {
  let binder = emptyBinder();
  for (let index = 0; index < count; index += 1) binder = saveDesign(binder, cleanDesign({ name: `Card ${index}` }), { openUid: null, now: "2026-12-11T00:00:00Z", random }).binder;
  return binder;
};

test("five steps in order, one decision each, with neighbours and numbers", () => {
  assert.deepEqual([...FORGE_STEPS], ["type", "power", "effect", "look", "finish"]);
  assert.equal(stepNumber("type"), 1);
  assert.equal(stepNumber("finish"), 5);
  assert.equal(stepBeside("type", -1), null);
  assert.equal(stepBeside("look", 1), "finish");
  assert.equal(stepBeside("finish", 1), null);
  assert.ok(isForgeStep("effect") && !isForgeStep("art") && !isForgeStep(undefined));
});

test("a new card is legal, plain, named afresh and drawn to fit, and never repeats a name in the binder", () => {
  const design = newDesign(["Taken Name"], seededRandom(1));
  assert.deepEqual(customCardProblems(FORGE_MENU, specOf(design)), []);
  assert.equal(design.kind, "Attack");
  assert.deepEqual(design.effects, []);
  assert.deepEqual(design.scene, fittingScene("Attack", "Mid"));
  const names = new Set();
  for (let seed = 1; seed <= 40; seed += 1) names.add(newDesign([], seededRandom(seed)).name);
  assert.ok(names.size > 30, "new cards get different names");
  const first = freshName("Attack", [], seededRandom(3));
  assert.notEqual(freshName("Attack", [first], seededRandom(3)), first, "a name already in the binder is not given again");
});

test("while the Forge owns the name and the picture, a new type renames and redraws; once the player owns them, they stay", () => {
  const start = newDesign([], seededRandom(2));
  const defense = withChange(start, { kind: "Defense" }, ALL_AUTO, [], seededRandom(4));
  assert.notEqual(defense.name, start.name, "renamed for its new type");
  assert.deepEqual(defense.scene, fittingScene("Defense", defense.zone));
  const low = withChange(start, { zone: "Low" }, ALL_AUTO, [], seededRandom(4));
  assert.equal(low.name, start.name, "a new zone keeps the name");
  assert.deepEqual(low.scene, fittingScene("Attack", "Low"), "and redraws the picture");
  const kept = withChange(start, { kind: "Kata" }, NO_AUTO, [], seededRandom(4));
  assert.equal(kept.name, start.name);
  assert.deepEqual(kept.scene, start.scene);
  const uploaded = withChange({ ...start, picture: "data:image/png;base64,AAAA" }, { zone: "High" }, ALL_AUTO, []);
  assert.deepEqual(uploaded.scene, start.scene, "an uploaded picture is never redrawn under it");
  const typed = withChange(start, { kind: "Defense", name: "Mine" }, ALL_AUTO, []);
  assert.equal(typed.name, "Mine", "a name given with the change wins");
});

test("every type and zone has a picture, and a recipe keeps its name unless the binder already has it", () => {
  for (const kind of FORGE_KINDS) for (const zone of FORGE_MENU.zones) assert.ok(fittingScene(kind, zone).layers.length >= 1, `${kind} ${zone}`);
  const recipe = RECIPES[0];
  assert.equal(recipeDesign(recipe, []).name, recipe.design.name);
  const renamed = recipeDesign(recipe, [recipe.design.name.toUpperCase()], seededRandom(5));
  assert.notEqual(renamed.name.toLowerCase(), recipe.design.name.toLowerCase());
  assert.equal(renamed.kind, recipe.design.kind);
});

test("the Effect step offers four first picks, then every other effect once, grouped by who it lands on", () => {
  for (const kind of FORGE_KINDS) {
    const { picks, onThem, onYou } = effectChoices(kind);
    assert.equal(picks.length, 4, kind);
    const listed = [...picks, ...onThem, ...onYou].map((effect) => effect.id).sort();
    assert.deepEqual(listed, effectsFor(kind).map((effect) => effect.id).sort(), `${kind}: every effect once`);
    assert.ok(onThem.every((effect) => effectSide(effect) === "them") && onYou.every((effect) => effectSide(effect) === "you"));
  }
  assert.equal(effectSide(FORGE_MENU.effects.find((effect) => effect.id === "wetfloor")), "them");
  assert.equal(effectSide(FORGE_MENU.effects.find((effect) => effect.id === "draw")), "you");
  assert.deepEqual([1, 0.5, 1.5, 2].map(priceStep), ["+1", "+½", "+1½", "+2"]);
});

test("Finish: the Market by default, a free slot is taken, a full Market asks which card to swap, and nothing else is moved", () => {
  const empty = emptyBinder();
  assert.deepEqual(finishPlan({ dest: "market", binder: empty, slots: 1, uid: null, swapOut: null, blockedBy: null }), { kind: "room", slot: 1 });
  assert.deepEqual(finishPlan({ dest: "binder", binder: empty, slots: 1, uid: null, swapOut: null, blockedBy: null }), { kind: "binder" });
  assert.deepEqual(finishPlan({ dest: "market", binder: empty, slots: 1, uid: null, swapOut: null, blockedBy: "Second Printing" }), { kind: "blocked", reason: "Second Printing" });
  const full = { ...binderWith(2) };
  full.five = [full.designs[0].uid];
  assert.deepEqual(finishPlan({ dest: "market", binder: full, slots: 1, uid: null, swapOut: null, blockedBy: null }), { kind: "swap", out: null }, "nothing is swapped out without asking");
  assert.deepEqual(finishPlan({ dest: "market", binder: full, slots: 1, uid: null, swapOut: full.designs[0].uid, blockedBy: null }), { kind: "swap", out: full.designs[0].uid });
  assert.deepEqual(finishPlan({ dest: "market", binder: full, slots: 1, uid: null, swapOut: "NOTSTARR", blockedBy: null }), { kind: "swap", out: null }, "only a starred card can make room");
  assert.deepEqual(finishPlan({ dest: "binder", binder: full, slots: 1, uid: full.designs[0].uid, swapOut: null, blockedBy: null }), { kind: "stays", slot: 1 }, "a starred card being edited stays in its slot");
});

test("the step list and the checklist say what the card is, in plain words", () => {
  const design = cleanDesign({ name: "Slip", kind: "Attack", zone: "Low", power: 1, effects: [{ id: "wetfloor", amount: 1 }] });
  assert.equal(stepSummary(design, "type"), "Attack · Low");
  assert.equal(stepSummary(design, "power"), "Power 1 · costs 3");
  assert.equal(stepSummary(design, "effect"), "Wet Floor");
  assert.equal(stepSummary(cleanDesign({ kind: "Attack", effects: [] }), "effect"), "Optional");
  assert.deepEqual(finishChecklist(design), ["Attack, Low: plays by the rules", "Costs 3 Focus to buy: a fair price for what it does", "Rules written by the Forge", "Named “Slip”"]);
});

// The hooks docs/card-forge-v6-plan.md promises the Forge's how-to (the forge-tour.md study): each one is rendered by
// the Forge's own components, the same on phone and desktop. forge-resume arrives with the tour file itself.
const HOOKS = ["forge-start", "forge-show-me-how", "forge-type", "forge-zone", "forge-power-plus", "forge-power-minus", "forge-price", "forge-effect", "forge-card", "forge-name", "forge-pose", "forge-dest", "forge-swap", "forge-next", "forge-save", "forge-play", "forge-recipe"];
test("every spotlight hook the Forge's how-to names is rendered by the Forge", () => {
  const app = new URL("../../app/forge/", import.meta.url);
  const source = readdirSync(app).filter((name) => /^(card-forge-page|forge-[a-z-]+)\.tsx$/.test(name)).map((name) => readFileSync(new URL(name, app), "utf8")).join("\n");
  for (const hook of HOOKS) assert.match(source, new RegExp(`(data-tour|tour)=[^\\n>]{0,40}"${hook}"`), hook);
  assert.doesNotMatch(source, /data-tour="forge-[a-z-]+"[^>]*data-tour="/, "one hook per control");
});
