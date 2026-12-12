// Cut-over milestone 8 (docs/second-printing-cutover-plan.md): the bots read Second Printing cards from their effect
// programs (engine/bots/difficulty.mjs), generically, by action and amount, never by a card's ID or name: a labelled choice
// takes its best branch, a card the program asks them to give up is their least useful one, and an Armor's or Weapon's
// lasting bonus counts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${name}`, import.meta.url), "utf8"));
const base = await loadGameData();
const data = createSecondPrintingData(base, { ...read("runtime.json"), statuses: read("statuses.json") });
const fighters = base.cards.filter((card) => card.cardType === "Character");
const programOf = (card) => data.secondPrinting.programs.get(card.catalogId) ?? [];
const starters = base.definition.starterDeck.map((entry) => data.byId.get(entry.catalogId));
/** A starter Defense whose declaration offers "+Guard this strike" or "draw a card" (Cover Up). */
const CHOOSING_DEFENSE = starters.find((card) => card.subtype === "Defense" && programOf(card).some((op) => op.trigger === "onDefenseDeclared" && op.action === "choice"));
const ATTACK = starters.find((card) => card.subtype === "Attack" && card.zone === "High");

function yell(seed = 7) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]], table: { locations: false } });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  for (let step = 0; game.phase !== "Yell" && step < 20; step += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  const me = game.players[game.activePlayer];
  return { game, me, them: game.opponentOf(me) };
}

test("a labelled choice on a Defense takes its better branch: a card drawn beats one point of Guard", () => {
  const { game, me, them } = yell();
  const cover = game.cardInstance(CHOOSING_DEFENSE); them.hand.push(cover);
  const jab = game.cardInstance(ATTACK); me.hand.push(jab);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  for (let step = 0; game.pendingChoice && game.pendingChoice.kind !== "defense" && step < 10; step += 1) game.resolveChoice(game.defaultChoice());
  assert.equal(game.pendingChoice?.kind, "defense");
  assert.ok(game.resolveChoice({ optionId: cover.instanceId }));
  const pending = game.pendingChoice;
  assert.equal(pending?.kind, "sp-precommit");
  for (const level of ["certified", "master"]) {
    const picked = pending.options.find((option) => option.id === difficultyPolicy(level).chooseChoice(game, pending).optionId);
    assert.match(picked.label, /draw/, `${level} draws rather than take +1 Guard`);
  }
});

test("a Weapon's lasting ATK and an Armor's lasting DEF count toward what a planned Market buys", () => {
  // Read through the weighted Market's features (the same readings the planned score uses).
  const game = new SecondPrintingGame(data, { seed: 3, characters: [fighters[0], fighters[1]] });
  const lent = (card, component) => programOf(card).some((op) => op.trigger === "passive" && op.options?.scope === "whileEquipped" && op.options.component?.includes(component));
  const weapon = data.cards.find((card) => card.subtype === "Weapon" && lent(card, "ATK"));
  const armor = data.cards.find((card) => card.subtype === "Defense Equipment" && lent(card, "DEF"));
  assert.ok(weapon && armor);
  return import("../../engine/bots/difficulty.mjs").then(({ MARKET_FEATURES }) => {
    assert.ok(MARKET_FEATURES.attack(game, weapon) > 0, `${weapon.name} lends ATK`);
    assert.ok(MARKET_FEATURES.guard(game, armor) > 0, `${armor.name} lends DEF`);
  });
});

/** How often `stronger` beats `weaker`, alternating seats, on the same seeds. */
function winsFor(make, stronger, weaker, games, from) {
  let wins = 0;
  for (let index = 0; index < games; index += 1) {
    const seats = index % 2 === 0 ? [stronger, weaker] : [weaker, stronger];
    const policies = seats.map(difficultyPolicy);
    const seed = from + Math.floor(index / 2);
    const result = make(seed, [fighters[seed % 41], fighters[(seed * 7 + 3) % 41]]).run({ maxSteps: 60000, policy: { chooseAction: (game, legal) => policies[game.activePlayer].chooseAction(game, legal), chooseChoice: (game, pending) => policies[pending.playerId].chooseChoice(game, pending) } });
    assert.notEqual(result.winner, null);
    if (seats[result.winner] === stronger) wins += 1;
  }
  return wins;
}

// Re-recorded at cut-over M12: the bar was the retired First Printing's own count on these seeds (23/40, as the Second
// Printing's). Master must still win more than half.
test("Master beats Certified on the Second Printing in more than half of 40 seeded games", () => {
  const table = { balancedMarket: true };
  const second = winsFor((seed, characters) => new SecondPrintingGame(data, { seed, characters, table }), "master", "certified", 40, 900);
  assert.ok(second > 20, `Second Printing ${second}/40`);
});
