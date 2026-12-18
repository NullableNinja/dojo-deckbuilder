// Mutation sweep 2 (docs/decisions/test-integrity-mutation-sweep-2.md): three rules of engine/economy/packs.mjs that the
// live data never reaches, checked on a small hand-built economy context so they hold for any data. A pack's "Last
// one!" teaser marks only the card that completed the series; a series is gilded only when foils are on and it has
// cards, every one in foil; and a printing with no Clearance Level needs no clearing.
import assert from "node:assert/strict";
import test from "node:test";
import { editionUnlocked, revealPlan, seriesStatus } from "../../engine/economy/packs.mjs";

test("the completes-series teaser marks only the pack's last card", () => {
  const pack = { series: "series-a", cards: ["card-1", "card-2", "card-3"] };
  const e = {
    ownedCards: () => new Set(pack.cards),
    seriesStatus: () => [{ id: "series-a", complete: true }],
    subtypeOf: () => null,
    revealRules: { teasers: [{ when: "completes-series", stamp: "Last one!" }], maxTeased: 3 },
  };
  const plan = revealPlan(e, {}, pack);
  assert.equal(plan.completesSeries, true);
  assert.deepEqual(plan.order.map(({ key, teaser }) => [key, teaser?.stamp ?? null]), [["card-1", null], ["card-2", null], ["card-3", "Last one!"]]);
});

/** A context with one booster series of `ids` and one retired series of `retiredIds`, foil rules as given. */
const economy = ({ ids, retiredIds = ["old-1"], foilRules }) => ({
  boosters: [{ id: "series-a", name: "Series A" }],
  retired: [{ id: "retired-a", name: "Retired A", successor: "series-a", ids: retiredIds }],
  packById: new Map([["series-a", { id: "series-a" }]]),
  packIds: () => ids,
  seriesRewards: () => [],
  seriesLevel: new Map(),
  levelOf: () => 1,
  cardsPerPack: 5,
  unlockEverything: false,
  foilRules,
});

test("a series is gilded only with foil rules on, and never when it has no cards", () => {
  const state = { foils: ["card-1", "card-2"], opened: [] };
  const owned = new Set(["card-1", "card-2"]);
  const gilded = (context) => Object.fromEntries(seriesStatus(context, state, owned).map((series) => [series.id, series.gilded]));
  assert.deepEqual(gilded(economy({ ids: ["card-1", "card-2"], foilRules: { sheet: true } })), { "retired-a": false, "series-a": true }, "control: every card in foil");
  assert.deepEqual(gilded(economy({ ids: ["card-1", "card-2"], foilRules: null })), { "retired-a": false, "series-a": false }, "no foil rules: nothing is gilded");
  assert.deepEqual(gilded(economy({ ids: [], retiredIds: [], foilRules: { sheet: true } })), { "retired-a": false, "series-a": false }, "an empty series is not gilded");
});

test("a printing with no Clearance Level is cleared for every profile; one with a level waits for it", () => {
  const e = { editionLevel: new Map([["second-printing", 4]]), levelOf: (state) => state.level, unlockEverything: false };
  assert.equal(editionUnlocked(e, { level: 1 }, "house-printing"), true);
  assert.equal(editionUnlocked(e, { level: 1 }, "second-printing"), false);
  assert.equal(editionUnlocked(e, { level: 4 }, "second-printing"), true);
  assert.equal(editionUnlocked({ ...e, unlockEverything: true }, { level: 1 }, "second-printing"), true);
});
