// "Look at the top N … you may reveal 1 X and put it in your hand; put the rest on the bottom in your choice of order",
// and "each player may inspect up to 2": per-card proof on the real engine's host for every Second Printing card whose
// program inspects the top of the deck with a chosen bottom order, a reveal, or an "up to" count. Each card's own
// inspect operations run as printed; the test answers the questions and reads the deck and the events.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
import { runOps, resume } from "../../engine/effects/effect-program.mjs";
import { plainProgram } from "../../engine/effects/effect-compositions.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack, { starters: CANONICAL_STARTERS });
const fighters = base.cards.filter((card) => card.cardType === "Character");
const CHOSEN_ORDERS = ["chosen", "controller"];

/** Every inspect operation in a program, nested ones included. */
function inspectOps(program) {
  const found = [];
  const visit = (value) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== "object") return;
    if (value.action === "inspect") found.push(value);
    Object.values(value).forEach(visit);
  };
  visit(program);
  return found;
}
const programOf = (catalogId) => plainProgram(pack.programs[catalogId]);
const orderedInspects = Object.keys(pack.programs).flatMap((catalogId) => inspectOps(programOf(catalogId))
  .filter((op) => CHOSEN_ORDERS.includes(op.options?.remainder?.order))
  .map((op, index) => ({ catalogId, op, index })));

function newGame() {
  const game = new SecondPrintingGame(data, { seed: 5, characters: [fighters[0], fighters[1]] });
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  return game;
}
/** Dealt cards of the edition, each a different catalog ID, none of which the inspect may take (so all go to the bottom). */
function fillers(op, count) {
  const takes = op.options?.choose?.filter?.type ?? op.options?.choose?.filter?.actualType;
  return data.cards.filter((card) => card.edition === "second-printing" && card.designType && !["Fighter", "Junk"].includes(card.designType) && !card.designType.startsWith("Boss") && card.designType !== takes).slice(0, count);
}
/** Run the operation as seat 0's card, answering each question with `answer(request)`. */
function runInspect(game, catalogId, op, answer) {
  const source = game.cardInstance(data.byId.get(catalogId));
  const runBase = { host: game.host(), actorId: 0, sourceId: source.instanceId, catalogId, ctx: {}, trigger: "onPlay" };
  let outcome = runOps(runBase, [op]);
  const asked = [];
  for (let guard = 0; !outcome.done && guard < 20; guard += 1) {
    const request = outcome.continuation.queue[0].request;
    asked.push(request);
    outcome = resume(runBase, outcome.continuation, answer(request));
  }
  assert.ok(outcome.done, "every question answered");
  return asked;
}
const stackTop = (game, cards) => { const deck = game.players[0].deck; const instances = cards.map((card) => game.cardInstance(card)); deck.push(...instances); return instances; };

test("every card that prints \"in your choice of order\" for the bottom is covered here (21 cards, 23 inspects)", () => {
  assert.equal(new Set(orderedInspects.map((entry) => entry.catalogId)).size, 21);
  assert.equal(orderedInspects.length, 23);
});

for (const { catalogId, op, index } of orderedInspects) {
  const name = `${data.byId.get(catalogId).name} (${catalogId}${index ? `, inspect ${index + 1}` : ""})`;

  test(`${name}: the rest go to the bottom in the controller's order, first named deepest`, () => {
    const game = newGame();
    const seen = stackTop(game, fillers(op, op.amount)).reverse(); // the deck's top is the end of the array
    const wanted = [...seen].reverse().map((card) => card.instanceId); // the opposite of the order they were seen
    const asked = runInspect(game, catalogId, op, (request) => {
      if (request.prompt.startsWith("Take")) return [];
      return [wanted.find((id) => request.cards.includes(id))];
    });
    assert.equal(asked.filter((request) => !request.prompt.startsWith("Take")).length, seen.length - 1, "one question per card but the last");
    assert.deepEqual(game.players[0].deck.slice(0, seen.length).map((card) => card.instanceId), wanted);
  });

  test(`${name}: the card taken into hand is revealed`, () => {
    const game = newGame();
    const filter = op.options.choose.filter ?? {};
    const type = filter.type ?? filter.actualType;
    const takeable = data.cards.find((card) => card.edition === "second-printing" && (!type || card.designType === type) && (!filter.printedZoneIncludes || String(card.zone).includes(filter.printedZoneIncludes)) && !card.designType?.startsWith("Boss"));
    const [taken] = stackTop(game, [takeable, ...fillers(op, op.amount - 1)]);
    const before = game.events.length;
    runInspect(game, catalogId, op, (request) => request.prompt.startsWith("Take") ? [taken.instanceId] : [request.cards[0]]);
    assert.ok(game.players[0].hand.includes(taken), "taken into hand");
    const revealed = game.events.slice(before).filter((event) => event.type === "cards-revealed");
    assert.deepEqual(revealed.map((event) => [event.cards, event.source]), [[[takeable.catalogId], catalogId]]);
  });
}

const ARCHIVE_BASEMENT = "DDB-LOC-PPR-003";
const archiveInspect = () => inspectOps(programOf(ARCHIVE_BASEMENT))[0];

test("Archive Basement: \"may inspect up to 2\" offers 2, 1 or none, largest first", () => {
  const game = newGame();
  stackTop(game, fillers({}, 2));
  const asked = runInspect(game, ARCHIVE_BASEMENT, archiveInspect(), (request) => request.kind === "option" ? 0 : []);
  assert.deepEqual(asked[0].options.map((option) => option.label), ["Inspect 2", "Inspect 1", "Inspect none"]);
});

test("Archive Basement: inspecting none leaves the deck as it was", () => {
  const game = newGame();
  stackTop(game, fillers({}, 2));
  const deckBefore = game.players[0].deck.map((card) => card.instanceId);
  const asked = runInspect(game, ARCHIVE_BASEMENT, archiveInspect(), () => 0);
  assert.equal(asked.length, 1, "only the count is asked");
  assert.deepEqual(game.players[0].deck.map((card) => card.instanceId), deckBefore);
});

test("Archive Basement: inspecting 1 and returning it to the top leaves the deck as it was; the second card is never seen", () => {
  const game = newGame();
  const [second, first] = stackTop(game, fillers({}, 2));
  const deckBefore = game.players[0].deck.map((card) => card.instanceId);
  const asked = runInspect(game, ARCHIVE_BASEMENT, archiveInspect(), (request) => request.kind === "option" ? 1 : [first.instanceId]);
  assert.ok(!asked.some((request) => request.cards?.includes(second.instanceId)), "only the top card is looked at");
  assert.deepEqual(game.players[0].deck.map((card) => card.instanceId), deckBefore);
});

test("Archive Basement: inspecting 2 returns up to 1 to the top and bottoms the other, as before", () => {
  const game = newGame();
  const [second, first] = stackTop(game, fillers({}, 2));
  runInspect(game, ARCHIVE_BASEMENT, archiveInspect(), (request) => request.kind === "option" ? 2 : [second.instanceId]);
  const deck = game.players[0].deck;
  assert.equal(deck.at(-1), second, "kept on top");
  assert.equal(deck[0], first, "the other to the bottom");
});

test("a bot ordering the bottom keeps the order the cards were seen in (the order every bot used before it was asked)", () => {
  const game = newGame();
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  const me = game.players[game.activePlayer];
  const seen = [...fillers({ options: { choose: { filter: { type: "Defense" } } } }, 3)].map((card) => game.cardInstance(card));
  me.deck.push(...[...seen].reverse()); // seen[0] on top
  const kata = game.cardInstance(data.byId.get("DDB-KAT-CORE-020")); // takes only a Defense: none here, all three go under
  me.hand.push(kata);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: kata.instanceId }));
  const bot = difficultyPolicy("master");
  for (let guard = 0; game.pendingChoice && guard < 10; guard += 1) assert.ok(game.resolveChoice(bot.chooseChoice(game, game.pendingChoice)));
  assert.deepEqual(me.deck.slice(0, 3), seen, "the first seen goes deepest, as before the question was asked");
});
