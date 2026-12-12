// Combat math on the Second Printing engine: combat XP, Defense Practice and Tempo (rules Ch. 8), with the starter
// cards. Fixtures pick cards by canonical properties. (The First Printing's Location, Weapon, Armor and Speed card
// cases went with the printing, cut-over M12.)
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";

const data = await loadSecondPrintingGameData();
const num = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
const sum = (parts) => parts.reduce((total, part) => total + part.value, 0);

const starter = (type, zone) => data.cards.find((card) => card.cardType === "Starter" && card.details?.Type === type && card.zone === zone);
const highAttack = starter("Attack", "High");
const midAttack = starter("Attack", "Mid");
const highGuard = starter("Defense", "High");
const midGuard = starter("Defense", "Mid");

/** A two-player game paused in player 0's Yell, with no Location, Equipment or statuses. */
function table() {
  const game = new SecondPrintingGame(data, { seed: 5, mode: "standard-clash", players: 2 });
  while (!(game.phase === "Yell" && game.activePlayer === 0)) {
    game.advanceAutomaticEvents();
    if (game.pendingChoice) { game.resolveChoice(game.defaultChoice()); continue; }
    if (game.phase === "Yell" && game.activePlayer === 0) break;
    game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  game.currentLocation = null;
  for (const player of game.players) Object.assign(player, { equipment: [], played: [], statuses: [], exhaustedEquipment: [], hand: [], tempSpeed: 0, attackCount: 0, nextAttackPower: 0, nextAttackFlow: false, tempo: false });
  const [attacker, defender] = game.players;
  return { game, attacker, defender };
}
const equip = (game, player, card) => { const instance = game.cardInstance(card); player.equipment.push(instance); player.played.push(instance); return instance; };
function strike(game, attacker, defender, attackCard, defenseCard = null) {
  const card = game.cardInstance(attackCard); attacker.hand.push(card);
  const defense = defenseCard ? game.cardInstance(defenseCard) : undefined; if (defense) defender.hand.push(defense);
  const result = game.resolveAttack(attacker, defender, card, { defenseCard: defense, zone: card.zone, useTempo: false });
  assert.equal(result.block, Math.max(0, sum(result.breakdown.blockParts) - result.breakdown.piercing), "the Defense breakdown adds up");
  assert.equal(result.attack, sum(result.breakdown.attackParts), "the Attack breakdown adds up");
  return result;
}
const part = (parts, label) => parts.find((entry) => entry.label === label)?.value ?? 0;

test("fixtures exist", () => {
  for (const fixture of [highAttack, midAttack, highGuard, midGuard]) assert.ok(fixture);
});

test("every legal Attack and every legal Defense card earn XP, Hit or Block", () => {
  const { game, attacker, defender } = table();
  const xp = () => [attacker.xp, defender.xp];
  const before = xp();
  attacker.atk = 0; defender.def = 10;
  assert.equal(strike(game, attacker, defender, highAttack, highGuard).damage, 0);
  assert.deepEqual(xp(), [before[0] + 1, before[1] + 1], "a Blocked Attack still earns the attacker XP");
  attacker.atk = 5; defender.def = 0;
  const mid = xp();
  assert.ok(strike(game, attacker, defender, highAttack, highGuard).damage > 0);
  assert.deepEqual(xp(), [mid[0] + 1, mid[1] + 1], "a failed Defense still earns the defender XP");
  defender.hp = defender.maxHp;
  const late = xp();
  assert.ok(strike(game, attacker, defender, highAttack).damage < defender.maxHp);
  assert.deepEqual(xp(), [late[0] + 1, late[1]], "no Defense card, no Defense XP");
});

test("Defense Practice is not a played Defense: the first Defense card each round is still the first", () => {
  const { game, attacker } = table();
  const practiced = game.cardInstance(highGuard); attacker.hand.push(practiced);
  assert.ok(game.practice(attacker, practiced));
  assert.equal(attacker.turnStats.defenseCount ?? 0, 0);
  assert.equal(Boolean(attacker.turnStats.playedDefenseSinceLastTurn), false);
});

const goesFirst = (game, first, second) => { game.turnOrder = [first.id, second.id]; game.turnOrderSpeeds = { [first.id]: game.currentSpeed(first), [second.id]: game.currentSpeed(second) }; };
// Tempo (engine/tempo.mjs): whoever goes first in the order Honor locked holds it; +1 at a Speed lead of 0 or 1.
test("Tempo gives +1 Attack Power only to the attacker who goes first", () => {
  const faster = table();
  faster.attacker.tempo = true; faster.attacker.speed = faster.defender.speed + 1; goesFirst(faster.game, faster.attacker, faster.defender);
  const card = faster.game.cardInstance(highAttack); faster.attacker.hand.push(card);
  const result = faster.game.resolveAttack(faster.attacker, faster.defender, card, { zone: card.zone });
  assert.equal(part(result.breakdown.attackParts, "Tempo"), data.definition.turn.tempoAttackPower);
  assert.equal(faster.attacker.tempo, false, "Tempo is spent");
  for (const gap of [0, -1]) {
    const slower = table();
    slower.attacker.tempo = true; slower.attacker.speed = slower.defender.speed + gap; goesFirst(slower.game, slower.defender, slower.attacker);
    const attack = slower.game.cardInstance(highAttack); slower.attacker.hand.push(attack);
    assert.equal(part(slower.game.resolveAttack(slower.attacker, slower.defender, attack, { zone: attack.zone }).breakdown.attackParts, "Tempo"), 0, "an attacker who goes second gets no Tempo, even at a tie");
    assert.equal(slower.attacker.tempo, true, "unused Tempo is kept");
  }
});

test("Tempo gives +1 Guard to the Defense card of the defender who goes first", () => {
  const { game, attacker, defender } = table();
  defender.tempo = true; defender.speed = attacker.speed + 1; goesFirst(game, defender, attacker);
  assert.equal(part(strike(game, attacker, defender, highAttack).breakdown.blockParts, "Tempo"), 0, "no Defense card, no Tempo Guard");
  assert.equal(defender.tempo, true);
  const result = strike(game, attacker, defender, highAttack, highGuard);
  assert.equal(part(result.breakdown.blockParts, "Tempo"), data.definition.turn.tempoDefenseGuard);
  assert.equal(defender.tempo, false);
});

test("Tempo compares current Speed, and a Boss by its printed Speed", () => {
  const { game, attacker, defender } = table();
  attacker.tempo = true; attacker.speed = defender.speed + 1;
  defender.statuses.push({ id: "test:speed", action: "modifySpeed", amount: 2, duration: "endOfRound" });
  assert.equal(game.hasTempoAdvantage(attacker, defender), false, "a timed Speed bonus counts");
  const boss = { isBoss: true, speed: attacker.speed - 1, tempSpeed: 5, statuses: [], equipment: [] };
  assert.equal(game.hasTempoAdvantage(attacker, boss), true, "the Boss's printed Speed is used");
});
