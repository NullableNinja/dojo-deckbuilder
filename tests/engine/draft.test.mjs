// F3 draft runs (engine/run/draft.mjs): seeded offers from a data filter, the wins/strikes record, and a drafted
// deck starting a real Second Printing game through positions.seats[].deck.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { applyPosition } from "../../engine/positions.mjs";
import { abandonDraftRun, createDraftRun, draftPool, draftRunProblems, draftSeatPosition, marketDraftFilter, matchesPoolFilter, pickCard, recordBout } from "../../engine/run/draft.mjs";

const data = await loadSecondPrintingGameData();
const filter = marketDraftFilter(data.definition, { editions: ["second-printing"] });
const fighters = data.cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

/** Drafts a whole run, always taking the offer's card at `slot`. */
function draftAll(seed, slot = 0) {
  let run = createDraftRun(data.cards, { seed, filter });
  const offers = [];
  while (run.status === "drafting") { offers.push(run.offer); run = pickCard(run, data.cards, run.offer[slot % run.offer.length]); }
  return { run, offers };
}

test("the pool is chosen by card data: only the Market decks of the printing, each card once", () => {
  const pool = draftPool(data.cards, filter);
  assert.ok(pool.length > 100);
  assert.equal(new Set(pool).size, pool.length);
  for (const id of pool) {
    const card = data.byId.get(id);
    assert.ok(data.definition.economy.market.decks.includes(card.deck), `${id} is a ${card.deck} card`);
    assert.equal(card.edition, "second-printing");
  }
  assert.equal(matchesPoolFilter({ deck: "Item Deck", tags: ["Punch"], fpCost: 3 }, { tagsAny: ["Kick"] }), false);
  assert.equal(matchesPoolFilter({ deck: "Item Deck", tags: ["Punch"], fpCost: 3 }, { tagsAny: ["Punch"], maxFpCost: 3 }), true);
});

test("the same seed offers the same cards and gives the same picks; another seed differs", () => {
  const first = draftAll(4242, 1);
  const again = draftAll(4242, 1);
  assert.deepEqual(again.offers, first.offers);
  assert.deepEqual(again.run, first.run);
  assert.notDeepEqual(draftAll(4243, 1).offers, first.offers);
  assert.equal(first.run.picks.length, 8);
  for (const offer of first.offers) { assert.equal(offer.length, 3); assert.equal(new Set(offer).size, 3); }
});

test("a run is plain JSON and survives a save round trip", () => {
  const run = pickCard(createDraftRun(data.cards, { seed: 77, filter }), data.cards, createDraftRun(data.cards, { seed: 77, filter }).offer[2]);
  const restored = JSON.parse(JSON.stringify(run));
  assert.deepEqual(restored, run);
  assert.deepEqual(draftRunProblems(restored), []);
  assert.deepEqual(pickCard(restored, data.cards, restored.offer[0]), pickCard(run, data.cards, run.offer[0]));
});

test("picks are pure and refuse a card that was not offered", () => {
  const run = createDraftRun(data.cards, { seed: 9, filter });
  const frozen = structuredClone(run);
  pickCard(run, data.cards, run.offer[0]);
  assert.deepEqual(run, frozen);
  const outside = draftPool(data.cards, filter).find((id) => !run.offer.includes(id));
  assert.throws(() => pickCard(run, data.cards, outside), /not in the current offer/);
});

test("wins W / strikes S: the run ends at 3 hires or 2 warning slips, and abandoning is a strike", () => {
  const { run } = draftAll(31);
  assert.equal(run.status, "fighting");
  assert.throws(() => pickCard(run, data.cards, "anything"), /No pick is open/);
  const hired = ["win", "loss", "win", "win"].reduce(recordBout, run);
  assert.deepEqual([hired.wins, hired.strikes, hired.status], [3, 1, "won"]);
  assert.throws(() => recordBout(hired, "win"), /No bout is open/);
  const fired = ["loss", "win", "loss"].reduce(recordBout, run);
  assert.deepEqual([fired.wins, fired.strikes, fired.status], [1, 2, "lost"]);
  const walked = abandonDraftRun(recordBout(run, "win"));
  assert.deepEqual([walked.strikes, walked.status], [1, "lost"]);
  assert.equal(abandonDraftRun(hired), hired);
});

test("a malformed stored run is reported, not trusted", () => {
  assert.deepEqual(draftRunProblems(null), ["not an object"]);
  const problems = draftRunProblems({ version: 2, seed: -1, picks: [3], offer: "x", status: "napping", wins: 0, strikes: "1", rules: { picks: 0 } });
  assert.ok(problems.length >= 6, problems.join("; "));
  assert.throws(() => createDraftRun(data.cards, { seed: 1, filter: { decks: ["No Such Deck"] } }), /pool holds 0 cards/);
  assert.throws(() => createDraftRun(data.cards, { filter }), /numeric seed/);
});

test("a drafted deck starts and finishes a real engine game", () => {
  const { run } = draftAll(2026, 2);
  const game = new SecondPrintingGame(data, { seed: 2026, rosters: [[fighters[0]], [fighters[5]]] });
  const before = game.players[0].deck.length + game.players[0].hand.length;
  applyPosition(game, { seats: [draftSeatPosition(run)] });
  const owned = [...game.players[0].deck, ...game.players[0].hand].map((card) => card.catalogId);
  assert.equal(owned.length, before + run.picks.length);
  for (const id of run.picks) assert.ok(owned.includes(id), `${id} is in the seat's cards`);
  assert.deepEqual(game.checkInvariants(), []);
  const result = game.run({ maxSteps: 60000 });
  assert.notEqual(game.winner, null);
  assert.ok(result);
});
