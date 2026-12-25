// "Put these in order" (app/mat/mat-order-sheet.tsx, app/mat/order-question.ts): the mat finds the engine's order
// questions by the request alone (no card is named), names the card asking, and turns the player's full order into the
// one-card-at-a-time answers the engine expects. Proven on the real engine: the deck's bottom ends up in the order chosen.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { decisionSourceId, orderAnswers, orderQuestionCards, orderQuestionPrompt } from "../../app/mat/order-question.ts";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const readSource = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack, { starters: CANONICAL_STARTERS });
const fighters = base.cards.filter((card) => card.cardType === "Character");
/** A Kata whose program looks at the top three and takes only a Defense, putting the rest under in the player's order. */
const ORDERING_KATA = "DDB-KAT-CORE-020";

/** A game in its first Yell with three Attacks on top of the active player's deck and the Kata in hand, played. */
function orderingGame() {
  const game = new SecondPrintingGame(data, { seed: 5, characters: [fighters[0], fighters[1]] });
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  const me = game.players[game.activePlayer];
  const attacks = data.cards.filter((card) => card.edition === "second-printing" && card.designType === "Attack").slice(0, 3).map((card) => game.cardInstance(card));
  me.deck.push(...[...attacks].reverse());
  const kata = game.cardInstance(data.byId.get(ORDERING_KATA));
  me.hand.push(kata);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: kata.instanceId }));
  return { game, me, attacks, kata };
}

test("the mat finds an order question by its request, with every card left; any other decision is not one", () => {
  const { game, kata } = orderingGame();
  const bot = difficultyPolicy("master");
  for (let guard = 0; game.pendingChoice && !orderQuestionCards(game.pendingChoice) && guard < 10; guard += 1) game.resolveChoice(bot.chooseChoice(game, game.pendingChoice));
  const pending = game.pendingChoice;
  assert.equal(orderQuestionCards(pending)?.length, 3, "three cards left to order");
  assert.equal(decisionSourceId(pending), kata.instanceId, "the card asking is the Kata played");
  assert.equal(orderQuestionCards(null), null);
  assert.equal(orderQuestionCards({ kind: "sp-program", options: [{ id: "a", label: "A" }], continuation: { request: { kind: "cards" } } }), null);
  assert.equal(orderQuestionCards({ kind: "defense", options: [] }), null);
});

test("Done answers the engine's questions in the player's order: the first tapped goes deepest", () => {
  const { game, me, attacks } = orderingGame();
  const bot = difficultyPolicy("master");
  const chosen = [attacks[2], attacks[0], attacks[1]].map((card) => card.instanceId);
  let queue = null;
  for (let guard = 0; game.pendingChoice && guard < 10; guard += 1) {
    const left = orderQuestionCards(game.pendingChoice);
    if (!left) { assert.ok(game.resolveChoice(bot.chooseChoice(game, game.pendingChoice))); continue; }
    queue ??= orderAnswers(chosen, left);
    assert.ok(game.resolveChoice({ optionId: queue.shift() }));
  }
  assert.deepEqual(queue, [], "every answer was asked for");
  assert.deepEqual(me.deck.slice(0, 3).map((card) => card.instanceId), chosen, "the deck's bottom, deepest first, is the order chosen");
});

test("an order of all but one card answers the same: the last one left goes on top of the others", () => {
  assert.deepEqual(orderAnswers(["c", "a"], ["a", "b", "c"]), ["c", "a"]);
  assert.deepEqual(orderAnswers(["c", "a", "b"], ["a", "b", "c"]), ["c", "a"]);
});

test("an order question names the card asking, once", () => {
  assert.equal(orderQuestionPrompt("Collate and Conquer", "Card to put on the very bottom"), "Collate and Conquer: choose the card to put on the very bottom");
  assert.equal(orderQuestionPrompt(null, "Next card on the bottom, above the last"), "Choose the next card on the bottom, above the last");
  assert.equal(orderQuestionPrompt("Collate and Conquer", "Night Desk: Card to put on the very bottom"), "Night Desk: choose the card to put on the very bottom", "the engine's asker is kept, not doubled");
});

test("the sheet: 44px targets, Undo and Done, arrow keys, a live status line, both themes from tokens, no card named", () => {
  const sheet = readSource("app/mat/mat-order-sheet.tsx");
  const css = readSource("app/mat/mat-order-sheet.css");
  assert.match(sheet, /ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1/);
  assert.match(sheet, /onClick=\{undo\} disabled=\{!order\.length\}>Undo</);
  // Undo disables itself as the order empties: focus has to move first, or it drops to the page (A11y review of #588).
  assert.match(sheet, /const undo = \(\) => \{\n\s*if \(order\.length <= 1\) sheetRef\.current\?\.querySelector<HTMLButtonElement>\("\.qd-order__card"\)\?\.focus\(\);\n\s*setOrder/);
  assert.match(sheet, /disabled=\{!ready\}>Done/);
  assert.match(sheet, /role="status"/);
  assert.match(sheet, /useSheetTabTrap/);
  assert.doesNotMatch(sheet + readSource("app/mat/order-question.ts"), /DDB-[A-Z]{3}-/, "no Catalog ID in the mat's order code");
  assert.match(css, /\.qd-order__card \{[^}]*min-height: 44px/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|rgba?\(/i, "tokens only");
  assert.doesNotMatch(css, /font-size: (?:[0-9]|1[01])px/, "no text under 12px");
});
