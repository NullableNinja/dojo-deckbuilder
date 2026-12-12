// Ronin Reroll: "Once per game, after a Market card or Location is revealed, discard it and reveal a replacement
// from the same deck." Offered on reveal events; spent only when taken.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";

const data = await loadSecondPrintingGameData();
const ronin = data.cards.find((card) => card.name === "Ronin Reroll");
const other = data.cards.find((card) => card.name === "Auntie Parry");
const newGame = () => createSecondPrintingModeGame(data, { seed: 8, mode: "quick-duel", characters: [ronin, other] });

test("Ronin Reroll is offered the opening Location and can replace it once", () => {
  const game = newGame();
  const pending = game.pendingChoice ?? (game.presentQueuedChoice(), game.pendingChoice);
  assert.equal(pending?.characterAbility, "character.revealReplacementOnceGame");
  assert.deepEqual(pending.options.map((option) => option.id), ["skip", "reroll"]);
  const first = game.currentLocation.catalogId;
  game.resolveChoice({ optionId: "reroll" });
  assert.notEqual(game.currentLocation.catalogId, first, "a replacement Location is revealed");
  assert.ok(game.locationDiscard.some((card) => card.catalogId === first));
  assert.ok(game.events.some((event) => event.type === "character-ability" && event.resolver === "character.revealReplacementOnceGame"));
  assert.equal(game.pendingChoice?.characterAbility === "character.revealReplacementOnceGame", false, "once per game: no second offer");
});

test("declining keeps the reroll; a Market reveal on Ronin's own turn offers it again", () => {
  const game = newGame();
  game.presentQueuedChoice();
  game.resolveChoice({ optionId: "skip" });
  game.activePlayer = 0;
  const slot = 2;
  const removed = game.market.splice(slot, 1)[0];
  game.marketDiscard.push(removed);
  game.refillMarketSlot(slot);
  game.presentQueuedChoice();
  const revealed = game.market[slot];
  assert.equal(game.pendingChoice?.reveal?.kind, "market");
  game.resolveChoice({ optionId: "reroll" });
  assert.notEqual(game.market[slot].instanceId, revealed.instanceId, "the revealed Market card is replaced in its slot");
  assert.ok(game.marketDiscard.includes(revealed));
});
