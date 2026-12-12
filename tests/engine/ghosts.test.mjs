// F4 ghost shape (engine/run/ghosts.mjs): ghosts are validated against the card pool, invalid ones are dropped with a
// reason, and a legal ghost becomes a real engine opponent through positions.seats[].deck.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { applyPosition } from "../../engine/positions.mjs";
import { createDraftRun, draftPool, marketDraftFilter, pickCard } from "../../engine/run/draft.mjs";
import { GHOST_LIMITS, fileGhost, ghostOpponent, ghostProblems, sortGhosts } from "../../engine/run/ghosts.mjs";

const data = await loadSecondPrintingGameData();
const pool = { cards: data.cards, definition: data.definition };
const fighters = data.cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const legalDeck = draftPool(data.cards, marketDraftFilter(data.definition)).slice(0, 10);
const notDeckLegal = data.cards.find((card) => !data.definition.economy.market.decks.includes(card.deck) && card.cardType !== "Character").catalogId;
const ghost = { handle: "Floor 4 Temp", fighter: fighters[3], deck: legalDeck, floor: 4, seed: 9001 };

test("a well-formed ghost is legal and filed as a clean copy", () => {
  assert.deepEqual(ghostProblems(ghost, pool), []);
  const filed = fileGhost({ ...ghost, handle: "  Floor 4 Temp  ", extra: "dropped" }, pool);
  assert.deepEqual(filed, ghost);
  assert.notEqual(filed.deck, ghost.deck);
});

test("malformed ghosts are rejected with a reason each", () => {
  const cases = [
    [null, /not an object/],
    [{ ...ghost, handle: "" }, /handle is empty/],
    [{ ...ghost, handle: "x".repeat(GHOST_LIMITS.maxHandle + 1) }, /handle is longer/],
    [{ ...ghost, handle: "<script>" }, /handle has characters/],
    [{ ...ghost, fighter: "NOPE-001" }, /fighter NOPE-001 is not a known card/],
    [{ ...ghost, fighter: legalDeck[0] }, /is not a Character/],
    [{ ...ghost, deck: "cards" }, /deck is not a list/],
    [{ ...ghost, deck: [...legalDeck, "NOPE-002"] }, /NOPE-002 is not a known card/],
    [{ ...ghost, deck: [notDeckLegal] }, /which a deck may not hold/],
    [{ ...ghost, deck: [fighters[0]] }, /which a deck may not hold/],
    [{ ...ghost, deck: Array.from({ length: GHOST_LIMITS.maxDeck + 1 }, () => legalDeck[0]) }, /the cap is 40/],
    [{ ...ghost, floor: 0 }, /floor must be/],
    [{ ...ghost, floor: 8 }, /floor must be/],
    [{ ...ghost, seed: 1.5 }, /seed is not/],
  ];
  for (const [bad, reason] of cases) {
    const problems = ghostProblems(bad, pool);
    assert.ok(problems.some((problem) => reason.test(problem)), `${JSON.stringify(bad)?.slice(0, 80)} -> ${problems.join("; ")}`);
    assert.throws(() => fileGhost(bad ?? {}, pool), /Not a legal ghost/);
    assert.throws(() => ghostOpponent(bad ?? {}, pool), /Not a legal ghost/);
  }
});

test("the engine never trusts a ghost: a mixed batch keeps the legal ones and drops the rest with reasons", () => {
  const { kept, dropped } = sortGhosts([ghost, { ...ghost, floor: 99 }, "junk", { ...ghost, handle: "Second" }], pool);
  assert.deepEqual(kept.map((entry) => entry.handle), ["Floor 4 Temp", "Second"]);
  assert.deepEqual(dropped.map((entry) => entry.index), [1, 2]);
  assert.ok(dropped.every((entry) => entry.problems.length > 0));
  assert.deepEqual(sortGhosts(undefined, pool), { kept: [], dropped: [] });
});

test("a drafted deck files as a ghost, and the ghost starts and finishes a real engine game as the opponent", () => {
  let run = createDraftRun(data.cards, { seed: 515, filter: marketDraftFilter(data.definition) });
  while (run.status === "drafting") run = pickCard(run, data.cards, run.offer[0]);
  const filed = fileGhost({ handle: "Old Me", fighter: fighters[7], deck: run.picks, floor: 3, seed: run.seed }, pool);
  const { roster, position } = ghostOpponent(filed, pool, { seat: 1 });
  assert.deepEqual(position.seats[1].deck, filed.deck);
  const game = new SecondPrintingGame(data, { seed: filed.seed, rosters: [[fighters[0]], roster] });
  assert.equal(game.players[1].character.catalogId, filed.fighter);
  const before = game.players[1].deck.length + game.players[1].hand.length;
  applyPosition(game, position);
  assert.equal(game.players[1].deck.length + game.players[1].hand.length, before + filed.deck.length);
  assert.deepEqual(game.checkInvariants(), []);
  game.run({ maxSteps: 60000 });
  assert.notEqual(game.winner, null);
});
