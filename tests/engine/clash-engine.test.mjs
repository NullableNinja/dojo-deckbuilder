// The browser loader builds the canonical base data (the Second Printing engine is built on it) from the generated JSON.
import assert from "node:assert/strict";
import test from "node:test";
import { clashData } from "../../app/mat/clash-engine.ts";
import { loadGameData } from "../../engine/rules-loader.mjs";

test("the browser loader builds the same engine data the Node loader does", async () => {
  const data = clashData();
  const node = await loadGameData();
  assert.ok(data.definition.modes.some((mode) => mode.id === "standard-clash" && mode.executable.engine));
  assert.deepEqual([...data.byId.keys()], [...node.byId.keys()]);
  assert.deepEqual([...data.cardEffectById.keys()], [...node.cardEffectById.keys()]);
  // The base the Second Printing builds on: every fighter and the canonical starter deck, nothing else.
  const starters = new Set(node.definition.starterDeck.map((entry) => entry.catalogId));
  assert.ok(node.cards.every((card) => card.cardType === "Character" || starters.has(card.catalogId)));
  // The 41 base fighters, plus any fighter dropped in content/additions/fighters/ (docs/content/README.md).
  assert.ok(node.cards.filter((card) => card.cardType === "Character").length >= 41);
  assert.ok([...starters].every((id) => data.byId.has(id) && data.cardEffectById.has(id)));
});
