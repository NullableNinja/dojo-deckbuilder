// engine/economy/packs.mjs drawFoil at the edges of its weighted roll. A roll that no weight spends (every weight 0,
// or float rounding left a sliver over at the top) is clamped to the pool's first card; a roll inside the last card's
// share draws the last card. Pinned so the clean-up of the unreachable fallback (lead, Dec 18) changes no outcome.
import assert from "node:assert/strict";
import test from "node:test";
import { drawFoil } from "../../engine/economy/packs.mjs";

const POOL = ["card-a", "card-b", "card-c"];
/** A hand-built economy context whose foil weights are `weights`, in pool order. */
const economy = (weights) => ({
  foilCurrency: "foil-sheet",
  foilDraw: { cost: 1 },
  foilDrawBlocker: () => null,
  foilPool: () => POOL,
  foilWeight: (_state, _owned, key) => weights[POOL.indexOf(key)],
  ownedCards: () => new Set(),
  packOfCard: new Map(),
  settle: (state) => ({ state, report: null }),
});
const state = (rngSeed) => ({ rngSeed, packSerial: 0, foils: [], wallet: { "foil-sheet": 1 }, packHistory: [] });

test("a roll that no weight spends draws the pool's first card", () => {
  for (let seed = 1; seed <= 20; seed += 1) assert.deepEqual(drawFoil(economy([0, 0, 0]), state(seed)).cards, ["card-a"], `seed ${seed}`);
});

test("a roll inside the last card's share draws the last card, and the draw is spent and recorded", () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const drawn = drawFoil(economy([0, 0, 1]), state(seed));
    assert.deepEqual(drawn.cards, ["card-c"], `seed ${seed}`);
    assert.equal(drawn.state.wallet["foil-sheet"], 0);
    assert.deepEqual(drawn.state.packHistory.map((entry) => entry.kind), ["foil-draw"]);
  }
});
