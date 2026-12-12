// Second Printing pack (content/editions/second-printing): generated from the combat-v3 card models, in sync with
// them, internally consistent, and honest about what the engine can run.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { editionAttackTags, programReasons } from "../../engine/game.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const dir = "content/editions/second-printing";
const manifest = read(`${dir}/manifest.json`), cards = read(`${dir}/cards.json`).cards, effects = read(`${dir}/effects.json`).programs, coverage = read(`${dir}/coverage.json`);
const source = readFileSync(new URL("../../content/editions/second-printing/source/published-models.json", import.meta.url), "utf8");

test("the pack matches the current card models (rerun node scripts/build/build-cards.mjs when this fails)", () => {
  assert.equal(manifest.sha256, createHash("sha256").update(source).digest("hex"));
  assert.equal(cards.length, JSON.parse(source).models.length);
});

test("every card has a unique catalog ID, a known engine type, and its program keyed to a real card", () => {
  const ids = new Set(cards.map((card) => card.catalogId));
  assert.equal(ids.size, cards.length);
  for (const card of cards) {
    assert.ok(["Technique", "Item", "Combo", "Location", "Character", "Boss", "Starter"].includes(card.cardType), card.catalogId);
    assert.equal(card.edition, "second-printing");
  }
  for (const id of Object.keys(effects)) assert.ok(ids.has(id), `program for unknown card ${id}`);
});

test("coverage adds up, and a card only counts as running when nothing blocks it", () => {
  const { runs, blocked, unprogrammed, locked } = coverage.totals;
  assert.equal(runs + blocked + unprogrammed + locked, cards.length);
  // The interpreter's own inspection is the only judge: a card runs exactly when it reports nothing missing (its
  // program, and what the card itself prints about it: keyword limits, a Learned Combo's window and completeness), and
  // for a Boss piece, when the Boss host reaches every operation.
  const byId = new Map(cards.map((card) => [card.catalogId, card]));
  const attackTags = editionAttackTags(cards);
  // A retained starter with no Technique effect runs as the core rule that names it (Bad Habit: the canonical economy's
  // once-a-Yell discard for 1 Focus), dealt in the canonical starter deck.
  const definition = JSON.parse(readFileSync(new URL("../../content/dojo-game.json", import.meta.url), "utf8")).definition;
  for (const card of coverage.cards.filter((entry) => entry.coreRule)) {
    assert.equal(effects[card.catalogId], undefined, card.catalogId);
    assert.equal(definition.economy[card.coreRule.replace(/^economy\./, "")]?.catalogId, card.catalogId, card.catalogId);
    assert.ok(definition.starterDeck.some((entry) => entry.catalogId === card.catalogId), card.catalogId);
  }
  for (const card of coverage.cards.filter((entry) => !entry.coreRule)) {
    // (A program waiting for an Attack tag no Attack of the edition prints never acts: that blocks it too.)
    const missing = effects[card.catalogId] ? programReasons(byId.get(card.catalogId), effects[card.catalogId], attackTags) : ["no program"];
    if (card.status === "runs") assert.deepEqual(missing, [], card.catalogId);
    if (card.status === "blocked") { assert.ok(missing.length > 0, card.catalogId); assert.deepEqual(card.blockers, missing, card.catalogId); }
  }
});

test("the runtime pack the mat plays holds exactly the Market cards, Locations, Learned Combos, Boss pieces and starters that run", () => {
  const runtime = read(`${dir}/runtime.json`);
  const market = new Set(["Attack", "Defense", "Kata", "Consumable", "Weapon", "Armor", "Gear", "Reaction Item", "Location", "Learned Combo", "Boss Profile", "Boss Stage", "Boss Attack", "Boss Defense", "Boss Technique"]);
  // A starter whose whole text is a core rule (Bad Habit) travels with the dealt starters, so the deck shows its face.
  const runs = coverage.cards.filter((card) => card.status === "runs" && (market.has(card.type) || card.coreRule)).map((card) => card.catalogId).sort();
  assert.deepEqual(runtime.cards.map((card) => card.catalogId).sort(), runs);
  for (const id of runs) assert.deepEqual(runtime.programs[id], effects[id]);
  // How Combos are learned and paid for travels with the pack; a Combo's authoring policy does not.
  assert.deepEqual(runtime.learnedCombos, read(`${dir}/learned-combos.json`));
  assert.ok(runtime.cards.some((card) => card.designType === "Learned Combo"));
  for (const card of runtime.cards) assert.equal(card.combo?.comboMode, undefined, card.catalogId);
});
