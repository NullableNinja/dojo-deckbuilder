// The Card Forge (app/forge/card-forge.ts): designs stay on the menu, old free-text designs migrate, share codes round-trip
// without pictures, and the card on screen is the card the engine builds.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blankDesign, cleanDesign, costOf, decodeDesign, encodeDesign, faceOf, FORGE_MENU, randomName, rulesOf, specOf } from "../../app/forge/card-forge.ts";
import { buildCustomCard } from "../../engine/custom-cards.mjs";

test("a share code round-trips a design, leaving an uploaded picture on the device", () => {
  const design = { ...blankDesign(), name: "Überstunden-Hieb ✦", picture: "data:image/jpeg;base64,AAAA" };
  const code = encodeDesign(design);
  assert.match(code, /^f2\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeDesign(code), { ...design, picture: null });
  assert.equal(decodeDesign("nonsense"), null);
  assert.equal(decodeDesign("f2.!!!"), null);
});

test("anything loaded is kept on the menu: ranges, effects for the type, at most two, no repeats", () => {
  const clean = cleanDesign({ kind: "Defense", zone: "Sideways", power: 99, effects: [{ id: "focus", amount: 1 }, { id: "counter", amount: 9 }, { id: "counter", amount: 1 }, { id: "draw", amount: 1 }, { id: "riposte", amount: 1 }], name: "x".repeat(80), scene: { layers: [{ kind: "cast", id: "alice", x: 4, y: 1, scale: 1 }, { kind: "monster", id: "x" }] } });
  assert.equal(clean.kind, "Defense");
  assert.equal(clean.zone, "High");
  assert.equal(clean.power, FORGE_MENU.kinds.Defense.max);
  assert.deepEqual(clean.effects, [{ id: "counter", amount: 2 }, { id: "draw", amount: 1 }], "focus is an Attack effect; counter is clamped and kept once; two at most");
  assert.equal(clean.name.length, 40);
  assert.deepEqual(clean.scene.layers.map((layer) => [layer.id, layer.x]), [["alice", 1]], "scenes are bounded too");
});

test("old free-text designs and f1 links still open, as a plain card with their name, flavor and art", () => {
  const legacy = { v: 1, name: "Old Idea", designType: "Defense", cost: 20, focus: 9, rail: [{ label: "Guard", value: "4" }, { label: "Zone", value: "Low" }], rules: "Anything at all", flavor: "Back when.", cast: ["ILL-BOB"], foil: true };
  const code = `f1.${Buffer.from(JSON.stringify(legacy)).toString("base64url")}`;
  const opened = decodeDesign(code);
  assert.deepEqual({ ...opened, picture: undefined }, { v: 2, name: "Old Idea", kind: "Defense", zone: "Low", power: 4, effects: [], flavor: "Back when.", scene: { layers: [{ kind: "cast", id: "bob", pose: null, x: 0.5, y: 1, scale: 1, flip: false }] }, foil: true, picture: undefined });
});

test("the card on screen is the card the engine builds: cost and rules text come from the Forge", () => {
  const design = { ...blankDesign(), power: 4, effects: [{ id: "draw", amount: 2 }] };
  const face = faceOf(design);
  const { card } = buildCustomCard(FORGE_MENU, specOf(design));
  assert.equal(face.fpCost, card.fpCost);
  assert.equal(face.fpCost, costOf(design));
  assert.equal(face.rulesText, rulesOf(design));
  assert.equal(face.rulesText, "On Hit: draw 2 cards.");
});

test("a Kata design has no zone or power on its spec, always has an effect, and its scene rides on the card", () => {
  const kata = cleanDesign({ ...blankDesign(), kind: "Kata", effects: [] });
  assert.equal(kata.effects.length, 1, "a Kata starts with an effect");
  const spec = specOf(kata);
  assert.equal(spec.zone, undefined);
  assert.equal(spec.power, undefined);
  const { card } = buildCustomCard(FORGE_MENU, spec);
  assert.equal(card.subtype, "Kata");
  assert.deepEqual(card.art.scene.layers.map((layer) => layer.id), kata.scene.layers.map((layer) => layer.id));
});

test("the random name generator draws one word from each list, the last naming the card's type, within 40 characters", () => {
  const names = JSON.parse(readFileSync(new URL("../../content/forge-names.json", import.meta.url), "utf8"));
  for (const list of [names.first, names.second, ...Object.values(names.finals)]) assert.equal(new Set(list).size, 50);
  let seed = 1;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const kind of ["Attack", "Defense", "Kata"]) for (let draw = 0; draw < 200; draw += 1) {
    const name = randomName(kind, random);
    assert.ok(name.length <= 40, name);
    assert.ok(names.finals[kind].some((word) => name.endsWith(word)), `${name} ends with a ${kind} word`);
  }
});
