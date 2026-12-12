// Making a card in the Card Forge (Card Forge v4, M2): the price explained part by part, effect help, the printed
// cards a design is priced like, templates and "Surprise me", backdrops and stage presets, and the art desk's Undo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { buildCustomCard, customCardCost, customCardCostParts, customCardProblems, nearestPrintedCards } from "../../engine/custom-cards.mjs";
import { cleanDesign, decodeDesign, encodeDesign, FORGE_MENU, specOf } from "../../app/forge/card-forge.ts";
import { costPartsOf, effectHelp, formatFocus, pricedLike } from "../../app/forge/forge-pricing.ts";
import { BACKDROPS, STAGE_PRESETS, withBackdrop, withPreset } from "../../app/forge/forge-starters.ts";
import { fittingScene, RECIPES } from "../../app/forge/forge-flow.ts";
import { emptyHistory, HISTORY_LIMIT, recordEdit, redoEdit, undoEdit } from "../../app/forge/forge-history.ts";
import { cleanScene } from "../../app/forge/forge-scene.ts";
import { contains, opaqueBox, visibleArea, WHOLE_CANVAS } from "../../app/forge/forge-layer-geometry.ts";
import { readdirSync } from "node:fs";

const data = await loadGameData();
const menu = data.forge;

/** Every mechanically distinct design the menu allows: kind, zone, power, and up to two effects with their amounts. */
function* allSpecs() {
  for (const [kindName, kind] of Object.entries(menu.kinds)) {
    const offered = menu.effects.filter((effect) => effect.kinds.includes(kindName));
    const singles = offered.flatMap((effect) => Array.from({ length: effect.max - effect.min + 1 }, (_, step) => [{ id: effect.id, amount: effect.min + step }]));
    const pairs = offered.flatMap((first, index) => offered.slice(index + 1).flatMap((second) => singles.filter(([entry]) => entry.id === first.id).flatMap(([a]) => singles.filter(([entry]) => entry.id === second.id).map(([b]) => [a, b]))));
    const effectSets = [...(kind.minEffects ? [] : [[]]), ...singles, ...pairs];
    const bodies = kind.zone ? menu.zones.flatMap((zone) => Array.from({ length: kind.max - kind.min + 1 }, (_, step) => ({ zone, power: kind.min + step }))) : [{}];
    for (const body of bodies) for (const effects of effectSets) yield { catalogId: "FORGE-ALL", name: "Every design", kind: kindName, ...body, effects };
  }
}

test("the cost parts sum to the cost for every one of the menu's 3,925 designs, and the formula is unchanged", () => {
  let count = 0;
  for (const spec of allSpecs()) {
    count += 1;
    assert.deepEqual(customCardProblems(menu, spec), [], JSON.stringify(spec));
    const parts = customCardCostParts(menu, spec);
    const sum = parts.reduce((total, part) => total + part.value, 0);
    assert.ok(Number.isInteger(customCardCost(menu, spec)), "a whole Focus cost");
    assert.equal(sum, customCardCost(menu, spec));
    // The formula as it was written before the parts: power + base + zone + effects, rounded up, capped.
    const kind = menu.kinds[spec.kind];
    const effects = spec.effects.reduce((total, entry) => total + menu.effects.find((effect) => effect.id === entry.id).weight * entry.amount, 0);
    assert.equal(sum, Math.min(menu.maxCost, Math.ceil((kind.stat ? spec.power : 0) + kind.baseCost + (kind.zone ? menu.zoneCost[spec.zone] ?? 0 : 0) + effects)));
    assert.ok(parts.every((part) => typeof part.label === "string" && part.label.length > 0));
  }
  assert.equal(count, 3925);
});

test("a cost is always a whole number, even when a menu weight is not a half (0.3, 0.22, 0.78)", () => {
  const synthetic = (weights) => ({ ...menu, effects: menu.effects.map((effect) => ({ ...effect, weight: weights[effect.id] ?? effect.weight, weightByKind: undefined })) });
  // 2 + 0.78 + 0.22 is 3 on paper, but 3.0000000000000004 in floating point: rounding that up would charge 4.
  const kata = { catalogId: "FORGE-T", name: "Hundredths", kind: "Kata", effects: [{ id: "draw", amount: 1 }, { id: "focus", amount: 1 }] };
  assert.equal(customCardCost(synthetic({ draw: 0.78, focus: 0.22 }), kata), 3);
  assert.equal(customCardCost(synthetic({ draw: 0.3, focus: 0.3 }), kata), 3, "2 + 0.6 rounds up to 3");
  assert.deepEqual(customCardCostParts(synthetic({ draw: 0.3, focus: 0.3 }), kata).at(-1), { label: "Rounded up", value: 0.4 });
  for (const weights of [{ draw: 0.3, focus: 0.3, weaken: 0.3, inkblot: 0.7 }, { draw: 0.78, focus: 0.22, inkblot: 0.39, scorch: 0.11 }]) {
    const odd = synthetic(weights);
    for (const spec of allSpecs()) {
      const cost = customCardCost(odd, spec);
      assert.ok(Number.isInteger(cost), `${JSON.stringify(spec)} costs ${cost}`);
      const sum = customCardCostParts(odd, spec).reduce((total, part) => total + part.value, 0);
      assert.ok(Math.abs(sum - cost) < 1e-9, `the parts add up to ${cost}, not ${sum}`);
    }
  }
});

test("the slip names each part: power, the kind, the zone, each effect, rounding and the cap", () => {
  const design = cleanDesign({ kind: "Attack", zone: "Any", power: 4, effects: [{ id: "weaken", amount: 1 }] });
  assert.deepEqual(costPartsOf(design), [
    { label: "Attack Power 4", value: 4 }, { label: "Attack", value: 1 }, { label: "Any zone", value: 0.5 }, { label: "Weaken their next Attack ×1", value: 0.5 },
  ]);
  const odd = cleanDesign({ kind: "Attack", zone: "Mid", power: 4, effects: [{ id: "weaken", amount: 1 }] });
  assert.deepEqual(costPartsOf(odd).at(-1), { label: "Rounded up", value: 0.5 });
  const heavy = cleanDesign({ kind: "Attack", zone: "Any", power: 5, effects: [{ id: "scorch", amount: 2 }, { id: "laminate", amount: 1 }] });
  assert.deepEqual(costPartsOf(heavy).at(-1), { label: "Capped at 9", value: -3 });
  assert.equal(buildCustomCard(menu, specOf(heavy)).card.fpCost, 9);
  assert.deepEqual([formatFocus(4), formatFocus(0.5, true), formatFocus(-3, true)], ["4", "+0.5", "−3"]);
});

test("every effect on the menu says what it does: its own help, or its status's summary", () => {
  for (const effect of FORGE_MENU.effects) {
    const help = effectHelp(effect);
    assert.ok(help.length > 10, `${effect.id} has help`);
    assert.ok(help.length < 160, `${effect.id}'s help fits on one line: ${help}`);
    if (!effect.status) assert.equal(help, effect.help, `${effect.id} carries its own help line`);
  }
});

test("priced like: the nearest printed Second Printing cards are of the same kind, nearest in cost, and always the same", () => {
  const runtime = JSON.parse(readFileSync(new URL("../../content/editions/second-printing/runtime.json", import.meta.url), "utf8"));
  const printed = { cards: runtime.cards, byId: new Map(runtime.cards.map((card) => [card.catalogId, card])) };
  const cards = { forge: menu, cards: runtime.cards, programs: runtime.programs };
  for (const spec of [
    { catalogId: "FORGE-P1", name: "A", kind: "Attack", zone: "High", power: 4, effects: [{ id: "draw", amount: 1 }] },
    { catalogId: "FORGE-P2", name: "D", kind: "Defense", zone: "Mid", power: 3, effects: [{ id: "counter", amount: 2 }] },
    { catalogId: "FORGE-P3", name: "K", kind: "Kata", effects: [{ id: "focus", amount: 1 }, { id: "power", amount: 1 }] },
  ]) {
    const first = nearestPrintedCards(cards, spec, 2);
    assert.equal(first.length, 2);
    assert.deepEqual(nearestPrintedCards(cards, spec, 2), first, "deterministic");
    const cost = customCardCost(menu, spec);
    const sameKind = printed.cards.filter((card) => card.cardType === "Technique" && card.subtype === spec.kind);
    const bestGap = Math.min(...sameKind.map((card) => Math.abs(card.fpCost - cost)));
    for (const entry of first) {
      assert.equal(printed.byId.get(entry.catalogId).subtype, spec.kind);
      assert.equal(entry.fpCost, printed.byId.get(entry.catalogId).fpCost);
    }
    assert.equal(Math.abs(first[0].fpCost - cost), bestGap, "the first is as close in cost as any printed card of its kind");
  }
  // The app's copy reads the same data the engine loads.
  const design = cleanDesign({ kind: "Kata", effects: [{ id: "focus", amount: 1 }, { id: "power", amount: 1 }] });
  assert.deepEqual(pricedLike(design), nearestPrintedCards(cards, specOf(design), 2));
});

test("the recipes are legal, fairly priced designs with their own names and one line each", () => {
  assert.equal(RECIPES.length, 6);
  assert.equal(new Set(RECIPES.map((recipe) => recipe.design.name)).size, RECIPES.length, "every recipe has its own name");
  for (const { id, pitch, design } of RECIPES) {
    assert.deepEqual(customCardProblems(menu, specOf(design)), [], id);
    assert.ok(pitch.length > 10 && pitch.length < 70, `${id}: one short line`);
  }
  assert.deepEqual(RECIPES.map((recipe) => recipe.design.kind).sort(), ["Attack", "Attack", "Attack", "Defense", "Defense", "Kata"]);
});

test("a backdrop and the stage presets ride on the art, survive a share code, and leave older cards unchanged", () => {
  const presetPoses = JSON.parse(readFileSync(new URL("../../app/assets/forge/actors-runtime/manifest.json", import.meta.url), "utf8")).actors;
  for (const preset of STAGE_PRESETS) {
    assert.ok(preset.scene.layers.length >= 1, preset.id);
    for (const layer of preset.scene.layers.filter((entry) => entry.kind === "cast")) assert.ok(presetPoses[layer.id].poses.some((pose) => pose.id === layer.pose), `${preset.id}: ${layer.id} ${layer.pose}`);
  }
  assert.ok(BACKDROPS.length >= 4 && BACKDROPS.every((backdrop) => /^[a-z0-9-]+$/.test(backdrop.id)));
  const scene = withBackdrop(withPreset({ layers: [] }, STAGE_PRESETS[0].scene), "ink-wash");
  assert.equal(scene.backdrop, "ink-wash");
  assert.equal(withPreset(scene, STAGE_PRESETS[1].scene).backdrop, "ink-wash", "a preset keeps the backdrop");
  assert.equal(withBackdrop(scene, BACKDROPS[0].id).backdrop, undefined, "plain paper is no backdrop");
  const design = cleanDesign({ kind: "Attack", scene });
  assert.equal(decodeDesign(encodeDesign(design)).scene.backdrop, "ink-wash");
  assert.equal(buildCustomCard(menu, specOf(design)).card.art.scene.backdrop, "ink-wash");
  assert.equal(cleanScene({ layers: [], backdrop: "<script>" }).backdrop, undefined);
  const plain = buildCustomCard(menu, specOf(cleanDesign({ kind: "Attack" }))).card.art.scene;
  assert.ok(!("backdrop" in plain), "a card without a backdrop builds exactly as before");
});

test("Undo and Redo: one step per edit, a whole drag as one step, at most 30 steps kept", () => {
  let history = emptyHistory();
  history = recordEdit(history, "a");
  history = recordEdit(history, "b", "drag-1");
  history = recordEdit(history, "b2", "drag-1");
  assert.deepEqual(history.past, ["a", "b"], "the drag's later moves merge into one step");
  const back = undoEdit(history, "c");
  assert.equal(back.state, "b");
  const again = redoEdit(back.history, back.state);
  assert.equal(again.state, "c");
  assert.equal(undoEdit(emptyHistory(), "x"), null);
  assert.equal(redoEdit(history, "x"), null);
  assert.deepEqual(recordEdit(back.history, "b").future, [], "a new edit clears Redo");
  for (let step = 0; step < 50; step += 1) history = recordEdit(history, step);
  assert.equal(history.past.length, HISTORY_LIMIT);
  assert.equal(history.past[0], 20);
});

/** A point of the stage (on a 1/100 grid) where a layer's visible body can be tapped: inside it and in no layer in front. */
function tappablePoint(layers, index) {
  const own = visibleArea(layers[index]);
  const front = layers.slice(index + 1).map(visibleArea);
  for (let x = 0; x <= 1; x += 0.01) for (let y = 0; y <= 1; y += 0.01) {
    if (contains(own, x, y) && !front.some((area) => contains(area, x, y))) return { x, y };
  }
  return null;
}

test("every layer of every recipe, fitting picture and stage preset can be tapped: no layer in front covers its whole body", () => {
  const pictures = Object.keys(menu.kinds).flatMap((kind) => menu.zones.map((zone) => [`picture ${kind} ${zone}`, fittingScene(kind, zone)]));
  const scenes = [...RECIPES.map((recipe) => [`recipe ${recipe.id}`, recipe.design.scene]), ...pictures, ...STAGE_PRESETS.map((preset) => [`preset ${preset.id}`, preset.scene])];
  assert.ok(scenes.some(([label]) => label === "recipe quick-jab") && scenes.some(([label]) => label === "preset duel") && scenes.some(([label]) => label === "preset ambush"));
  for (const [label, scene] of scenes) {
    scene.layers.forEach((layer, index) => assert.ok(tappablePoint(scene.layers, index), `${label}: ${layer.id} has a tappable point`));
  }
});

test("a layer's tap area is its picture's opaque body, measured for every pose and prop, and mirrors with the layer", () => {
  const runtime = new URL("../../app/assets/forge/", import.meta.url);
  const actors = readdirSync(new URL("actors-runtime/", runtime), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const layers = [
    ...readdirSync(new URL("props-runtime/", runtime)).filter((file) => file.endsWith(".webp")).map((file) => ({ kind: "prop", id: file.replace(/\.webp$/, ""), pose: null })),
    ...actors.flatMap((actor) => readdirSync(new URL(`actors-runtime/${actor}/`, runtime)).filter((file) => file.endsWith(".webp")).map((file) => ({ kind: "cast", id: actor, pose: file.replace(/\.webp$/, "") }))),
  ];
  assert.ok(layers.length > 90);
  for (const layer of layers) {
    const box = opaqueBox(layer);
    assert.notDeepEqual(box, WHOLE_CANVAS, `${layer.id} ${layer.pose ?? ""} has a measured box`);
    assert.ok(box.left < box.right && box.top < box.bottom && box.left >= 0 && box.bottom <= 1, `${layer.id} ${layer.pose ?? ""} box is inside its canvas`);
  }
  // In the Quick Jab recipe, Alice's body (the reviewer's taps at x 0.30 to 0.45, y 0.55) is not the dummy's.
  const jab = RECIPES.find((recipe) => recipe.id === "quick-jab").design.scene.layers;
  const dummy = visibleArea(jab[1]);
  for (const x of [0.3, 0.4, 0.45]) assert.ok(contains(visibleArea(jab[0]), x, 0.55) && !contains(dummy, x, 0.55), `Alice is tappable at ${x}`);
  const layer = { kind: "cast", id: "alice", pose: "punch-high", x: 0.5, y: 1, scale: 1, flip: false };
  const facing = visibleArea(layer), mirrored = visibleArea({ ...layer, flip: true });
  assert.ok(Math.abs((facing.left - 0.5) + (mirrored.right - 0.5)) < 1e-9, "flipping mirrors the body about the layer's centre");
  assert.deepEqual(opaqueBox({ kind: "cast", id: "nobody", pose: null }), WHOLE_CANVAS, "a picture without a measured box is all body");
});

test("a name typed key by key keeps its spaces on the card; an empty field is an Untitled card, never an empty name", () => {
  // The Name field shows the keys as typed and hands each one to cleanDesign (app/forge/forge-steps.tsx, the Look step).
  let card = cleanDesign({});
  for (const typed of ["", "P", "Paper", "Paper ", "Paper C", "Paper Cut Combo"]) {
    card = cleanDesign({ ...card, name: typed });
    assert.ok(card.name.length > 0, `"${typed}" never leaves the card without a name (the engine refuses one)`);
  }
  assert.equal(card.name, "Paper Cut Combo");
  assert.equal(cleanDesign({ name: "" }).name, "Untitled");
  assert.equal(cleanDesign({ name: "Paper " }).name, "Paper", "trailing space trimmed on the card while the field keeps it");
});
