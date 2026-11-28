// Combos that could never trigger, played out for real (owner report: "combos aren't triggering, so I can never
// reach Black Belt" — the Red Belt exam is "Trigger one learned Combo").
import test from "node:test";
import assert from "node:assert/strict";
import { loadGameData } from "../engine/rules-loader.mjs";
import { createModeGame } from "../engine/game-factory.mjs";

const data = await loadGameData();
const byName = (name) => data.cards.find((card) => card.name === name);
const hasTag = (card, tag) => (card.tags ?? []).some((entry) => entry.toLowerCase() === tag.toLowerCase());
const attackIn = (zone) => data.cards.find((card) => card.subtype === "Attack" && card.zone === zone);

function settle(game, pick = () => null) {
  for (let step = 0; step < 60 && game.pendingChoice && game.winner === null; step += 1) {
    const pending = game.pendingChoice;
    game.resolveChoice({ optionId: pick(pending) ?? pending.options.find((option) => option.id === "pass")?.id ?? game.defaultChoice().optionId });
  }
}
function until(game, stop, pick) {
  for (let step = 0; step < 600 && game.winner === null; step += 1) {
    game.advanceAutomaticEvents();
    if (stop(game)) return true;
    if (game.pendingChoice) { settle(game, pick); continue; }
    const legal = game.getLegalActions();
    game.applyAction(legal.find((action) => action.type === "pass" || action.type === "hide") ?? legal[0]);
  }
  return stop(game);
}
const yell = (seat) => (game) => game.phase === "Yell" && game.activePlayer === seat && !game.pendingChoice;
const completed = (game, name) => game.events.some((event) => event.type === "combo-completed" && event.combo === byName(name).catalogId);

function table(comboName, seed = 31) {
  const game = createModeGame(data, { seed, mode: "quick-duel" });
  const [me, them] = game.players;
  me.hp = me.maxHp = 999; them.hp = them.maxHp = 999;
  me.learnedCombos = [game.cardInstance(byName(comboName))];
  return game;
}
function play(game, seat, card, zone) {
  game.players[seat].hand.push(card);
  const action = game.getLegalActions().find((entry) => (entry.type === "play-attack" || entry.type === "play-card") && entry.cardId === card.instanceId);
  assert.ok(action, `${card.name} is playable`);
  game.applyAction(action);
  settle(game, (pending) => pending.kind === "attack-zone" ? (pending.options.some((option) => option.id === zone) ? zone : pending.options[0].id) : null);
}
/** The opponent attacks High; you block with a strong Defense and may Reverse with `reverse`. */
function blockOpponent(game, reverse = null) {
  const [me, them] = game.players;
  const defense = game.cardInstance(data.cards.find((card) => card.subtype === "Defense" && (card.zone === "Any" || String(card.zone).includes("High")) && Number(card.stats.Guard) >= 3));
  me.hand.push(defense);
  const reversal = reverse ? game.cardInstance(reverse) : null;
  if (reversal) me.hand.push(reversal);
  me.def = 20; them.atk = 1; me.atk = 15;
  const attack = game.cardInstance(attackIn("High"));
  them.hand.push(attack);
  game.applyAction(game.getLegalActions().find((entry) => entry.type === "play-attack" && entry.cardId === attack.instanceId));
  until(game, (current) => current.events.some((event) => event.type === "attack" && event.attacker === 1) && !current.pendingChoice,
    (pending) => pending.kind === "attack-zone" ? pending.options[0].id : pending.kind === "defense" && pending.playerId === 0 ? defense.instanceId : pending.kind === "reversal" && pending.playerId === 0 && reversal ? reversal.instanceId : null);
  me.def = 2; them.atk = 2;
}

test("a Combo can finish on a Consumable (Three-Piece & Hydration: Attack, Attack, Consumable)", () => {
  const game = table("Three-Piece & Hydration", 21);
  assert.ok(until(game, yell(0)));
  const [me, them] = game.players;
  me.atk = 15; them.def = 0; them.hand = [];
  play(game, 0, game.cardInstance(attackIn("High")));
  play(game, 0, game.cardInstance(attackIn("Mid")));
  play(game, 0, game.cardInstance(byName("Green Tea")));
  assert.ok(completed(game, "Three-Piece & Hydration"));
});

test("history from your own last turn still counts on your next turn (Three Breaths, One Regret)", () => {
  const game = table("Three Breaths, One Regret");
  const [me, them] = game.players;
  assert.ok(until(game, yell(0)));
  play(game, 0, game.cardInstance(data.cards.find((card) => card.subtype === "Kata" && hasTag(card, "Stance"))));
  assert.ok(until(game, yell(1)));
  blockOpponent(game);
  assert.ok(until(game, yell(0)));
  me.atk = 15; them.def = 0;
  play(game, 0, game.cardInstance(attackIn("Mid")));
  assert.ok(completed(game, "Three Breaths, One Regret"));
});

test("a Reversal that Hit counts as attack history (Wrong Door, Right Elbow)", () => {
  const game = table("Wrong Door, Right Elbow");
  assert.ok(until(game, yell(1)));
  blockOpponent(game, attackIn("High"));
  assert.ok(game.events.some((event) => event.type === "attack" && event.attacker === 0 && event.reversal && event.damage > 0));
  assert.ok(until(game, yell(0)));
  game.players[0].atk = 15; game.players[1].def = 0;
  play(game, 0, game.cardInstance(attackIn("Mid")), "Mid");
  assert.ok(completed(game, "Wrong Door, Right Elbow"));
});

test("Speed gained on your own turn counts until your next turn (Clock In, Block Out)", () => {
  const game = table("Clock In, Block Out");
  assert.ok(until(game, yell(0)));
  game.changeSpeed(game.players[0], 1, "endOfRound");
  assert.ok(until(game, yell(1)));
  blockOpponent(game, attackIn("High"));
  assert.ok(completed(game, "Clock In, Block Out"));
});

test("buying a Weapon counts as a Weapon purchase, until your next Ascend (Purchase Order of Pain)", () => {
  const game = table("Purchase Order of Pain");
  const [me, them] = game.players;
  assert.ok(until(game, (current) => current.phase === "Ascend" && current.activePlayer === 0 && !current.pendingChoice));
  const weapon = game.cardInstance(byName("Baseball Bat"));
  game.market.push(weapon); me.focus = 30;
  game.applyAction(game.getLegalActions().find((action) => action.type === "purchase" && action.cardId === weapon.instanceId));
  assert.ok(until(game, yell(0)));
  me.equipment.push(game.cardInstance(byName("Baseball Bat"))); me.atk = 15; them.def = 0;
  play(game, 0, game.cardInstance(attackIn("Mid")));
  assert.ok(completed(game, "Purchase Order of Pain"));
  assert.ok(until(game, (current) => current.phase === "Ascend" && current.activePlayer === 0));
  assert.equal(me.comboFacts.purchasesSinceLastAscend.length, 0, "the window closes at your next Ascend");
});

test("a Combo triggered before Blue Belt completes the Red Belt exam as soon as you are promoted", () => {
  const game = createModeGame(data, { seed: 5, mode: "quick-duel" });
  const me = game.players[0];
  me.comboTriggeredThisGame = true;
  const red = game.definition.progression.belts.findIndex((belt) => belt.exam?.kind === "combo");
  me.beltIndex = red - 2; me.xp = 999;
  me.completedTasks = Array.from({ length: red }, (_, index) => index);
  game.phase = "Ascend"; game.activePlayer = 0;
  assert.ok(game.promote(me), "promoted to the Belt before Red");
  assert.ok(me.completedTasks.includes(red), "the Red Belt exam is filed at once");
});
