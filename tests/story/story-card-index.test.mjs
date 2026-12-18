// The card faces and run catalog Story's board reads, built at build time (vite.config.ts virtual:saga-cards): the same
// catalog the engine deals from, every dealt card's face, and none of the rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { STORY_CARD_FIELDS, storyCardIndex } from "../../engine/story/catalog.mjs";
import { loadCatalog, loadSecondPrintingData } from "../../scripts/lib/story-package-fs.mjs";

const data = loadSecondPrintingData();
const index = storyCardIndex(data);

test("the board's catalog is the one chapter runs deal from", () => {
  assert.deepEqual(index.catalog, loadCatalog());
});

test("every dealt card has its face, with only the fields the screens show", () => {
  // Every card Story can deal: all but a Boss Profile written for a later Boss rules revision (the original rules refuse it).
  assert.equal(index.cards.length, data.cards.filter((card) => !card.bossRevision).length);
  for (const card of index.cards) {
    assert.ok(card.catalogId && card.name, `${card.catalogId} has a name`);
    for (const field of Object.keys(card)) assert.ok(STORY_CARD_FIELDS.includes(field), `${field} is a face field`);
    assert.equal(card.name, data.byId.get(card.catalogId).name);
  }
  const dealt = new Set([...index.catalog.starterDeck, ...Object.values(index.catalog.pools).flat()]);
  for (const id of dealt) assert.ok(index.cards.some((card) => card.catalogId === id), `${id} has a face`);
});

test("the index stays small: under 64 KB gzip, against about 280 KB for the card data and rules runtime it replaces", () => {
  assert.ok(gzipSync(JSON.stringify(index), { level: 9 }).length < 64 * 1024);
});
