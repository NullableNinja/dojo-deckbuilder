// Character abilities, status durations, Market prices and Belt rows of the retired engine parity audit (git
// history: docs/engine-parity-audit.md) (E-CH2, E-S1, E-S3, E-S4, E-M1-E-M4, E-B2, E-B6), on the Second Printing
// engine (its fighters are the First Printing's own).
// The First Printing Combo cases (E-CB2), Ink Fist's Green row (E-CH1: no Second Printing card prints a rules text
// without a number), Librarian Lin's Combo reveal (the Second Printing deals no Combo Deck) and the Market Aisle Map
// discount went with the printing (cut-over M12).
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";

const data = await loadSecondPrintingGameData();
const byName = (name) => { const card = data.cards.find((candidate) => candidate.name === name); assert.ok(card, name); return card; };
const anyOther = (character) => data.cards.find((card) => card.cardType === "Character" && card.catalogId !== character.catalogId && !(data.cardEffectById.get(card.catalogId)?.effects ?? []).length) ?? byName("Gramma Uppercut");
const greenIndex = data.definition.progression.belts.findIndex((belt) => belt.id === "green");

/** A two-player Quick Duel at player 0's Yell, with chosen Characters and empty hands. */
function yellTable({ character = null, opponent = null, seed = 41 } = {}) {
  const first = character ? byName(character) : byName("Gramma Uppercut");
  const second = opponent ? byName(opponent) : anyOther(first);
  const game = new SecondPrintingGame(data, { seed, characters: [first, second] });
  game.advanceAutomaticEvents();
  game.activePlayer = 0; game.turnOrder = [0, 1]; game.turnOrderPosition = 0;
  game.beginComboTurn(game.players[0]);
  game.phase = "Yell";
  for (const player of game.players) { player.hand = []; player.focus = 0; player.statuses = []; }
  return { game, me: game.players[0], foe: game.players[1] };
}
const give = (game, player, name) => { const card = game.cardInstance(byName(name)); player.hand.push(card); return card; };
const strike = (game, attacker, defender, card, options = {}) => game.resolveAttack(attacker, defender, card, { zone: printedZone(card), useTempo: false, ...options });
// A starter Kata with no Speed, Focus or choices of its own.
const plainKata = () => byName("Breathing Drill");
const printedZone = (card) => (/any/i.test(card.zone) ? "Mid" : card.zone.split(",")[0].trim());

// ---- E-CH2: Character events --------------------------------------------------------------------

test("Attack-declaration abilities read their canonical conditions (Wavey Davey)", () => {
  const { game, me, foe } = yellTable({ character: "Wavey Davey" });
  foe.def = 0;
  me.lastTurnWasHit = true;
  const result = strike(game, me, foe, give(game, me, "Basic Shin Kick"));
  assert.equal(result.breakdown.attackParts.find((part) => part.label === "Character")?.value, 1);
  const second = strike(game, me, foe, give(game, me, "Basic Shin Kick"));
  assert.equal(second.breakdown.attackParts.find((part) => part.label === "Character"), undefined, "first Attack each turn only");
});

test("being Hit sets 'Hit since your last turn' until your next Hide", () => {
  const { game, me, foe } = yellTable();
  me.def = 0;
  strike(game, foe, me, give(game, foe, "Basic Shin Kick"));
  assert.equal(me.lastTurnWasHit, true);
  game.hide(me);
  assert.equal(me.lastTurnWasHit, false);
});

test("Doodle Bopper may change a declared zone; at Green the changed Attack gets +1", () => {
  const { game, me, foe } = yellTable({ character: "Doodle Bopper" });
  me.beltIndex = greenIndex;
  const kick = give(game, me, "Basic Shin Kick");
  assert.equal(game.applyAction({ type: "play-attack", playerId: 0, cardId: kick.instanceId }), true);
  const zoneChoice = game.getPendingChoice();
  assert.equal(zoneChoice.kind, "attack-zone");
  assert.deepEqual(zoneChoice.options.map((option) => option.id), ["Low", "High", "Mid"], "printed zone first");
  assert.equal(game.resolveChoice({ optionId: "High" }), true);
  assert.equal(game.getPendingChoice().zone, "High");
  game.resolveChoice({ optionId: "pass" });
  const attack = game.events.findLast((event) => event.type === "attack");
  assert.equal(attack.zone, "High");
  assert.equal(attack.breakdown.attackParts.find((part) => part.label === "Character")?.value, 1);
  // Once per round: the next Attack keeps its printed zone without a choice.
  const second = give(game, me, "Basic Shin Kick");
  game.applyAction({ type: "play-attack", playerId: 0, cardId: second.instanceId });
  assert.equal(game.getPendingChoice().kind, "defense");
});

test("Miss Direction pays a discard to change the zone before any Defense", () => {
  const { game, me } = yellTable({ character: "Miss Direction" });
  const kick = give(game, me, "Basic Shin Kick");
  const fodder = give(game, me, "Bad Habit");
  game.applyAction({ type: "play-attack", playerId: 0, cardId: kick.instanceId });
  game.resolveChoice({ optionId: "Mid" });
  const discard = game.getPendingChoice();
  assert.equal(discard.kind, "card-movement");
  assert.deepEqual(discard.options.map((option) => option.id), [fodder.instanceId], "the Attack itself is not a cost");
  game.resolveChoice({ optionId: fodder.instanceId });
  assert.equal(game.getPendingChoice().kind, "defense");
  assert.equal(game.getPendingChoice().zone, "Mid");
  assert.ok(me.discard.includes(fodder));
});

test("Blurred Monk may slow itself to weaken an incoming Attack, then defends as usual", () => {
  const { game, me, foe } = yellTable({ opponent: "Blurred Monk" });
  const kick = give(game, me, "Basic Shin Kick");
  game.applyAction({ type: "play-attack", playerId: 0, cardId: kick.instanceId });
  const choice = game.getPendingChoice();
  assert.equal(choice.kind, "incoming-attack-choice");
  assert.equal(choice.playerId, 1);
  const speed = game.currentSpeed(foe);
  game.resolveChoice({ optionId: "accept" });
  assert.equal(game.currentSpeed(foe), speed - 1);
  assert.equal(game.getPendingChoice().kind, "defense");
  game.resolveChoice({ optionId: "pass" });
  const attack = game.events.findLast((event) => event.type === "attack");
  assert.equal(attack.breakdown.attackParts.find((part) => part.label === "Status")?.value, -1);
  game.finishTurn(); game.finishTurn();
  assert.equal(game.currentSpeed(foe), speed, "until end of round");
});

test("Crash Test Dummy trims a 4+ damage Hit; at Green it gains 1 Focus at its next Initiate", () => {
  const { game, me, foe } = yellTable({ opponent: "Crash Test Dummy" });
  foe.beltIndex = greenIndex; foe.def = 0;
  me.atk = 10;
  const result = strike(game, me, foe, give(game, me, "Basic Shin Kick"));
  assert.equal(result.damage, result.attack - result.block - 1);
  assert.ok(result.attack - result.block >= 4);
  assert.equal(foe.statuses.some((status) => status.action === "initiateFocus" && status.duration === "nextInitiate"), true);
  game.finishTurn();
  assert.equal(game.activePlayer, 1);
  assert.equal(foe.focus, 1);
});

test("Paper Crane's Kata Speed is current Speed and feeds Speed-gain Combo requirements", () => {
  const { game, me } = yellTable({ character: "Paper Crane" });
  const speed = game.currentSpeed(me);
  me.hand.push(game.cardInstance(plainKata()));
  game.playCard(me, me.hand.at(-1));
  assert.equal(game.currentSpeed(me), speed + 1);
  assert.equal(me.comboFacts.speedGainedSinceLastTurn, true, "Speed gains feed Combo requirements");
});

// ---- E-S1 / E-S3 / E-S4: status durations ----------------------------------------------------------

test("status durations end at the moments the rulebook names", () => {
  const { game, me, foe } = yellTable();
  game.addStatus(foe, { action: "modifyDefense", amount: 1, duration: "nextTurn" });
  game.addStatus(foe, { action: "modifySpeed", amount: -2, duration: "nextRound" });
  game.addStatus(foe, { action: "delayedDamage", amount: 3, duration: "endOfTargetNextTurn", sourcePlayerId: me.id });
  game.addStatus(foe, { action: "initiateFocus", amount: 2, duration: "nextInitiate" });
  game.addStatus(me, { action: "modifyAttackPower", amount: 1, duration: "turn" });
  const speed = game.currentSpeed(foe);
  assert.equal(game.statusValue(foe, "modifySpeed"), 0, "next round's Speed waits");
  const hp = foe.hp;
  game.hide(me); game.finishTurn();
  assert.equal(game.statusValue(me, "modifyAttackPower"), 0, "engine 'turn' statuses end with the turn");
  assert.equal(game.statusValue(foe, "modifyDefense"), 0, "'until your next turn' ends at that player's Initiate");
  assert.equal(foe.focus, 2, "next-Initiate Focus arrives");
  game.hide(foe);
  assert.equal(foe.hp, hp - 3, "delayed damage lands at the end of the target's turn");
  game.finishTurn();
  // The new round's Honor may stop on a choice (a Second Printing Location's scene reveal): answer it and go on.
  for (let step = 0; step < 20 && (game.pendingChoice || game.phase === "Honor"); step += 1) {
    if (game.pendingChoice) game.resolveChoice(game.defaultChoice()); else game.advanceAutomaticEvents();
  }
  assert.equal(game.currentSpeed(foe), speed - 2, "next round's Speed is current Speed now");
});

test("a next-Kata Focus bonus waits for a Kata", () => {
  const { game, me } = yellTable();
  game.addStatus(me, { action: "kataFocusBonus", amount: 1, duration: "nextKata", expires: "endOfTurn" });
  give(game, me, "Basic Shin Kick");
  assert.equal(me.statuses.length, 1);
  me.hand.push(game.cardInstance(plainKata()));
  const kata = me.hand.at(-1);
  const before = me.focus;
  game.playCard(me, kata);
  assert.equal(me.focus - before, Number(kata.focusValue) + 1 + (data.cardEffectById.get(kata.catalogId).effects.filter((effect) => effect.action === "gainFocus").reduce((sum, effect) => sum + Number(effect.amount ?? 0), 0)));
  assert.equal(me.statuses.filter((status) => status.action === "kataFocusBonus").length, 0);
});

test("Speed statuses change initiative (current Speed)", () => {
  const { game, me, foe } = yellTable();
  me.speed = 3; foe.speed = 3; me.tempSpeed = 0; foe.tempSpeed = 0;
  game.addStatus(foe, { action: "modifySpeed", amount: 2, duration: "endOfRound" });
  game.phase = "Honor";
  game.advanceAutomaticEvents();
  assert.equal(game.turnOrder[0], foe.id);
});

// ---- E-M1-E-M4: prices -----------------------------------------------------------------------------

test("discounts carry their qualifiers and floors, and a purchase consumes only the ones it used", () => {
  const { game, me } = yellTable();
  game.phase = "Ascend";
  const cheap = game.market.find((card) => Number(card.fpCost) < 5);
  const pricey = game.market.find((card) => Number(card.fpCost) >= 6);
  assert.ok(cheap && pricey);
  game.addStatus(me, { action: "modifyCost", amount: -1, duration: "nextPurchase", minimumPrintedCost: 5, floor: 4 });
  game.addStatus(me, { action: "modifyCost", amount: -1, duration: "nextTurn" });
  assert.equal(game.purchaseCost(me, cheap), Number(cheap.fpCost) - 1, "only the unqualified discount applies to a cheap card");
  assert.equal(game.purchaseCost(me, pricey), Number(pricey.fpCost) - 2);
  me.focus = 20;
  game.buy(me, cheap);
  assert.equal(me.statuses.filter((status) => status.action === "modifyCost").length, 2, "the 5+ discount was not used, so it stays");
});

test("a purchase refills its own Market slot", () => {
  const { game, me } = yellTable();
  game.phase = "Ascend"; me.focus = 30;
  const card = game.market[2];
  const nextFromDeck = game.marketDeck.at(-1);
  game.buy(me, card);
  assert.equal(game.market[2], nextFromDeck);
});

test("Coupon Carl: once per round during Ascend, a 5+ card costs 1 less, to a minimum of 4", () => {
  const { game, me } = yellTable({ character: "Coupon Carl, Black Belt in Fine Print" });
  game.phase = "Ascend"; me.focus = 40;
  const five = game.cardInstance(data.cards.find((card) => Number(card.fpCost) === 5 && game.definition.economy.market.decks.includes(card.deck)));
  const seven = game.cardInstance(data.cards.find((card) => Number(card.fpCost) === 7 && game.definition.economy.market.decks.includes(card.deck)));
  game.market.push(five, seven);
  assert.equal(game.purchaseCost(me, five), 4);
  assert.equal(game.purchaseCost(me, seven), 6);
  game.buy(me, seven);
  assert.equal(game.purchaseCost(me, five), 5, "once per round");
});

// ---- Belts ------------------------------------------------------------------------------------------

test("Attacks count toward the Brown exam's four cards in one turn (E-B2)", () => {
  const { game, me, foe } = yellTable();
  foe.def = 30;
  for (let index = 0; index < 2; index += 1) strike(game, me, foe, give(game, me, "Basic Shin Kick"));
  assert.equal(me.turnStats.playsThisTurn, 2);
});

test("Training Stripes follow the mode flag (E-B6)", () => {
  const game = new SecondPrintingGame(data, { seed: 3, mode: "standard-clash", players: 2 });
  const player = game.players[0];
  player.xp = 99;
  game.phase = "Ascend";
  assert.equal(game.awardTrainingStripe(player), false);
});
