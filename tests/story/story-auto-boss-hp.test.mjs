// Story Auto never the weak way to play (decision S4-12): its card choices weigh the card (never a junk card copied
// into its own opening hand), and with the boss next it heals first, at a rest or a shop it can pay for.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { createChapterRun } from "../../engine/story/chapter-run.mjs";
import { autoAction, landingScore } from "../../engine/story/sim.mjs";
import { kindOf } from "../../engine/story/board.mjs";

const ENV = demoEnv();
const fresh = () => createChapterRun(ENV, { arcId: "arc-009", chapterId: "ch-009-1", seed: 7 });
const starterIds = [...new Set(ENV.catalog.starterDeck)];
const worth = ENV.catalog.worth;
const junk = starterIds.find((id) => worth[id] <= 0);
const best = [...starterIds].sort((a, b) => worth[b] - worth[a])[0];

test("the catalog gives every dealt card a worth from its printed stats, and a junk starter is worth nothing", () => {
  assert.ok(starterIds.every((id) => Number.isFinite(worth[id])));
  assert.ok(junk, "the starter deck has a card that does nothing");
  assert.ok(worth[best] > 0);
});

test("a card choice weighs the card: copy the strongest, never junk over taking nothing, remove the weakest", () => {
  const choose = (cards, make) => {
    const state = fresh();
    state.queue = [{ kind: "choice", source: "deck", title: "Choose a card", options: [...cards.map((cardId) => ({ label: cardId, card: cardId, effects: [make(cardId)] })), { label: "Take nothing", walkAway: true }] }];
    const action = autoAction(ENV, state);
    return state.queue[0].options[action.option];
  };
  const copy = (cardId) => ({ kind: "card.add", cardId, to: "hand" });
  assert.equal(choose([junk, best], copy).card, best, "Opening Move copies the strongest card, not the first");
  assert.equal(choose([junk], copy).walkAway, true, "a junk card is never copied into the opening hand");
  assert.equal(choose([best, junk], (cardId) => ({ kind: "card.remove", cardId })).card, junk, "a shred takes the weakest card");
});

test("with the boss next and HP low, a rest and an affordable shop outrank an event; healthy, nothing changes", () => {
  const tiles = (kind) => [...ENV.pkg.chapters.get("ch-009-1").board.tiles.keys()].find((id) => kindOf(ENV, fresh(), id) === kind);
  const [rest, shop, event] = ["rest", "shop", "event"].map(tiles);
  const at = (lapsDone, hpShare, receipts) => { const state = fresh(); state.lapsDone = lapsDone; state.hp = Math.floor(state.maxHp * hpShare); state.receipts = receipts; return state; };
  const hurt = at(2, 0.5, 10);
  assert.ok(landingScore(ENV, hurt, rest) > landingScore(ENV, hurt, event), "the last lap, hurt: rest first");
  assert.ok(landingScore(ENV, hurt, shop) > landingScore(ENV, hurt, event), "a shop that sells a meal Auto can pay for");
  assert.ok(landingScore(ENV, at(2, 0.5, 0), shop) <= landingScore(ENV, at(2, 0.5, 0), event), "not a shop it cannot pay at");
  const lookAhead = at(1, 0.5, 10);
  assert.ok(landingScore(ENV, lookAhead, rest) > landingScore(ENV, lookAhead, event), "the gate opens when this lap ends: the same");
  const healthy = at(2, 0.95, 10);
  assert.ok(landingScore(ENV, healthy, event) > landingScore(ENV, healthy, rest), "healthy before the boss: the old order");
});
