// Cut-over milestone 1 (docs/second-printing-cutover-plan.md): every Second Printing match deals the rewritten starter
// deck (redesign/starters-v2) from the runtime pack the mat plays, through the generic starter overlay at the loader
// seam (engine/game.mjs). Starters are picked by what they print and run, never by name.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { CANONICAL_STARTERS, createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${name}`, import.meta.url), "utf8"));
const base = await loadGameData();
const pack = { ...read("runtime.json"), statuses: read("statuses.json") };
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");
const starterIds = base.definition.starterDeck.map((entry) => entry.catalogId);
const starters = starterIds.map((id) => data.byId.get(id));
const programOf = (card) => data.secondPrinting.programs.get(card.catalogId) ?? [];
const starterWith = (predicate) => starters.find((card) => predicate(programOf(card), card));
const actions = (program) => JSON.stringify(program);

// "On Hit: draw 1 card" (Basic Jab), "On Block: deal 1 direct damage" (High Guard), and the two choices.
const DRAWING_ATTACK = starterWith((program, card) => card.subtype === "Attack" && program.some((op) => op.trigger === "onHit" && actions(op).includes('"draw"')));
const COUNTER_GUARD = starterWith((program, card) => card.subtype === "Defense" && program.some((op) => op.trigger === "onBlock" && actions(op).includes('"loseHP"')));
const CHOOSING_DEFENSE = starterWith((program, card) => card.subtype === "Defense" && program.some((op) => op.action === "choice"));
const CHOOSING_ATTACK = starterWith((program, card) => card.subtype === "Attack" && program.some((op) => op.action === "choice"));

function newGame(seed = 7) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]], table: { locations: false } });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  return game;
}
function toYell(game) {
  for (let step = 0; game.phase !== "Yell" && step < 20; step += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
  const me = game.players[game.activePlayer];
  return { me, them: game.opponentOf(me) };
}
const give = (game, player, card) => { const instance = game.cardInstance(card); player.hand.push(instance); return instance; };
/** Answer every question: the defender defends with `defense` (or passes); a program's choice takes the option whose label matches `pick`. */
function settle(game, { defense = null, pick = null } = {}) {
  const asked = [];
  for (let step = 0; game.pendingChoice && step < 30; step += 1) {
    const pending = game.pendingChoice;
    asked.push(pending);
    const option = ["defense", "reaction"].includes(pending.kind)
      ? pending.options.find((entry) => entry.id === defense) ?? pending.options.find((entry) => entry.id === "pass")
      : pending.options.find((entry) => pick && pick.test(entry.label ?? "")) ?? pending.options[0];
    assert.ok(option && game.resolveChoice({ optionId: option.id }), `answer ${pending.kind}`);
  }
  assert.equal(game.pendingChoice, null);
  return asked;
}
const attackWith = (game, card, options) => { assert.ok(game.applyAction({ type: "play-attack", playerId: game.activePlayer, cardId: card.instanceId })); return settle(game, options); };

test("the starter deck deals the eleven rewritten starters: Starter identity, fixed deck, Second Printing face and program", () => {
  assert.equal(starters.length, 11);
  for (const card of starters) {
    assert.equal(card.edition, "second-printing", card.name);
    assert.equal(card.cardType, "Starter", card.name);
    assert.ok(!data.definition.economy.market.decks.includes(card.deck), `${card.name} never enters the Market`);
  }
  assert.equal(starters.filter((card) => programOf(card).length).length, 10, "ten Techniques run a program; Bad Habit keeps its core rule");
  for (const card of [DRAWING_ATTACK, COUNTER_GUARD, CHOOSING_DEFENSE, CHOOSING_ATTACK]) assert.ok(card, "each rewritten shape is dealt");
  const game = newGame(3);
  const dealt = game.players[0].deck;
  assert.equal(dealt.length, base.definition.starterDeck.reduce((total, entry) => total + entry.copies, 0), "the fixed 15-card deck");
  assert.ok(dealt.every((card) => card.edition === "second-printing"), "every dealt starter is the Second Printing card");
  assert.ok(!game.market.some((card) => card.cardType === "Starter"), "no starter in the Market row");
});

test("the rewritten Jab draws a card on a Hit, and only on a Hit", () => {
  const game = newGame();
  const { me, them } = toYell(game);
  them.def = 0;
  const jab = give(game, me, DRAWING_ATTACK);
  const hand = me.hand.length;
  attackWith(game, jab);
  assert.ok([...game.events].reverse().find((event) => event.type === "attack").damage > 0, "the Jab Hits");
  assert.equal(me.hand.length, hand - 1 + 1, "played the Jab, drew one");
  const blocked = newGame();
  const seats = toYell(blocked);
  const guard = give(blocked, seats.them, COUNTER_GUARD.zone === DRAWING_ATTACK.zone ? COUNTER_GUARD : CHOOSING_DEFENSE);
  const second = give(blocked, seats.me, DRAWING_ATTACK);
  const before = seats.me.hand.length;
  attackWith(blocked, second, { defense: guard.instanceId, pick: /Guard/ });
  assert.equal(seats.me.hand.length, before - 1, "a Blocked Jab draws nothing");
});

test("the rewritten High Guard deals 1 direct damage when it Blocks", () => {
  const game = newGame();
  const { me, them } = toYell(game);
  me.atk = 0;
  const guard = give(game, them, COUNTER_GUARD);
  const jab = give(game, me, DRAWING_ATTACK);
  const hp = me.hp;
  attackWith(game, jab, { defense: guard.instanceId });
  assert.equal(me.hp, hp - 1, "the attacker loses 1 HP directly");
});

test("Cover Up and Wild Swing offer both branches, and each branch does what it prints", () => {
  for (const pick of [/Guard/, /draw/]) {
    const game = newGame();
    const { me, them } = toYell(game);
    const cover = give(game, them, CHOOSING_DEFENSE);
    const jab = give(game, me, DRAWING_ATTACK);
    const hand = them.hand.length;
    const asked = attackWith(game, jab, { defense: cover.instanceId, pick });
    const choice = asked.find((pending) => pending.options.length === 2 && pending.options.some((option) => /Guard/.test(option.label ?? "")));
    assert.ok(choice, "both branches are offered");
    assert.ok(choice.options.some((option) => /draw/.test(option.label ?? "")));
    if (/draw/.test(pick.source)) assert.equal(them.hand.length, hand - 1 + 1, "the draw branch draws");
    else assert.equal(them.hand.length, hand - 1, "the Guard branch draws nothing");
  }
  for (const pick of [/Focus/, /Power/]) {
    const game = newGame();
    const { me, them } = toYell(game);
    them.def = 0;
    const swing = give(game, me, CHOOSING_ATTACK);
    const focus = me.focus;
    const asked = attackWith(game, swing, { pick });
    const choice = asked.find((pending) => pending.options.some((option) => /Focus/.test(option.label ?? "")) && pending.options.some((option) => /Power/.test(option.label ?? "")));
    assert.ok(choice, "both branches are offered");
    if (/Focus/.test(pick.source)) assert.ok(me.focus > focus, "the Focus branch gains Focus");
  }
});

test("seeded Second Printing matches with the rewritten starters play to a winner under the Certified bot", () => {
  for (const seed of [1, 2, 3, 4]) {
    const game = new SecondPrintingGame(data, { seed, characters: [fighters[seed], fighters[seed + 9]] });
    const result = game.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
    assert.notEqual(result.winner, null, `seed ${seed}`);
    assert.equal(game.invariantFailure, null, `seed ${seed}`);
    const attacks = game.events.filter((event) => event.type === "attack").map((event) => event.card);
    assert.ok(attacks.some((id) => starterIds.includes(id)), `seed ${seed}: starter Attacks were played`);
  }
});

test("an older table's canonical starters never read a rewritten program", () => {
  const older = createSecondPrintingData(base, pack, { starters: CANONICAL_STARTERS });
  for (const id of starterIds) {
    assert.equal(older.secondPrinting.programs.has(id), false, id);
    assert.equal(older.byId.get(id).subtype, base.byId.get(id).subtype, id);
  }
});
