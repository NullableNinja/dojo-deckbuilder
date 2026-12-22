// The card index (app/data/card-index.json) is derived from the card databases; it must never drift from them, or the
// shell would show different names, counts or fighters from the pages that load the full data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildCardIndex, buildRuntimeCardIndex, buildShellCardIndex, readShellSources, readSources, serializeIndex, INDEX_PATH, RUNTIME_INDEX_PATH, SHELL_INDEX_PATH } from "../../scripts/build/build-card-index.mjs";
import { checkShell } from "../../scripts/check/check-bundle-budget.mjs";

test("app/data/card-index.json matches the card databases (run `npm run cards:index` after changing them)", () => {
  assert.equal(readFileSync(new URL(`../../${INDEX_PATH}`, import.meta.url), "utf8"), serializeIndex(buildCardIndex(readSources())));
});

test("the index keeps every fighter and every Second Printing card, in catalog order, with the fields the shell reads", () => {
  const sources = readSources();
  const index = buildCardIndex(sources);
  const fighters = sources.baseCatalog.cards.filter((card) => card.cardType === "Character");
  assert.deepEqual(index.fighters.map((card) => card.catalogId), fighters.map((card) => card.catalogId));
  assert.deepEqual(index.secondPrinting.runtime.map((card) => card.catalogId), sources.secondPrintingRuntime.cards.map((card) => card.catalogId));
  assert.deepEqual(index.secondPrinting.collectible.map((card) => card.catalogId), sources.secondPrintingCollectible.cards.map((card) => card.catalogId));
  const [fighter] = fighters;
  assert.deepEqual(index.fighters[0], { catalogId: fighter.catalogId, name: fighter.name, cardType: fighter.cardType, deck: fighter.deck, flavorText: fighter.flavorText, stats: fighter.stats });
});

test("the index carries no retired First Printing card list", () => {
  const index = buildCardIndex(readSources());
  assert.equal(index.firstPrinting, undefined);
  assert.deepEqual(Object.keys(index).sort(), ["fighters", "note", "schemaVersion", "secondPrinting"]);
});

test("the index is small enough for the shell", () => {
  const bytes = readFileSync(new URL(`../../${INDEX_PATH}`, import.meta.url)).length;
  assert.ok(bytes < 260 * 1024, `card-index.json is ${bytes} bytes`);
});

test("app/data/shell-card-index.json matches the index (run `npm run cards:index` after changing the databases)", () => {
  assert.equal(readFileSync(new URL(`../../${SHELL_INDEX_PATH}`, import.meta.url), "utf8"), serializeIndex(buildShellCardIndex(buildCardIndex(readSources()), readShellSources())));
});

test("the shell slice keeps every fighter and collectible card, and every runtime card of the subtypes the shell reads", () => {
  const index = buildCardIndex(readSources());
  const { bossEquipmentSubtypes } = readShellSources();
  const shell = buildShellCardIndex(index, { bossEquipmentSubtypes });
  assert.deepEqual(shell.fighters, index.fighters, "Home's standees, the Daily Bout and the Quarterly Review's roster are the same fighters");
  assert.deepEqual(shell.secondPrinting.collectible, index.secondPrinting.collectible, "the career's booster series deal the same cards");
  const read = new Set(["Boss Profile", ...bossEquipmentSubtypes]);
  assert.deepEqual(shell.secondPrinting.bossCards, index.secondPrinting.runtime.filter((card) => read.has(card.subtype)), "the career's Boss Profiles and the Quarterly Review's Equipment, in runtime order");
  assert.ok(shell.secondPrinting.bossCards.length < index.secondPrinting.runtime.length / 3, "the slice leaves most runtime cards out of the shell");
});

test("app/data/runtime-card-index.json is the index's runtime list alone", () => {
  assert.equal(readFileSync(new URL(`../../${RUNTIME_INDEX_PATH}`, import.meta.url), "utf8"), serializeIndex(buildRuntimeCardIndex(buildCardIndex(readSources()))));
  assert.deepEqual(Object.keys(buildRuntimeCardIndex(buildCardIndex(readSources()))).sort(), ["note", "runtime", "schemaVersion"], "no fighters or collectible list carried again");
});

test("the shell reads only the slice; the build fails a shell carrying the full runtime list", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  assert.match(read("app/cards/card-index.ts"), /from "\.\.\/data\/shell-card-index\.json"/);
  assert.match(read("app/cards/runtime-card-index.ts"), /from "\.\.\/data\/runtime-card-index\.json"/);
  // The build's own check (scripts/check/check-bundle-budget.mjs, run by npm run build on the real shell files) tells
  // the two apart: the slice passes it, the full list does not.
  const shellWith = (path) => checkShell({ js: ["main-1.js"], css: [] }, () => `const cards=${read(path)};`).problems;
  assert.deepEqual(shellWith(SHELL_INDEX_PATH), []);
  assert.match(shellWith(RUNTIME_INDEX_PATH).join("\n"), /full Second Printing runtime card list/);
});
