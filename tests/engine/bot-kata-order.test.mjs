// The difficulty bots play support cards before their Attacks so the bonuses land, but a card whose printed play
// pays off only after Attacks this turn ("if you have played at least N Attacks this turn") waits until after them.
// The bot learns this from the engine (game.cardWantsAttacksFirst), which reads the card's program, never its name.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { playAwaitsMoreAttacks } from "../../engine/effects/effect-program.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const edition = "../../content/editions/second-printing/";
const pack = { cards: read(`${edition}cards.json`).cards, programs: read(`${edition}effects.json`).programs, statuses: read(`${edition}statuses.json`) };
const base = await loadGameData();
const fighters = base.cards.filter((card) => card.cardType === "Character");

// Cards are picked by what they print and run, never by name or ID, so rewriting one card does not break these tests.
const printedData = createSecondPrintingData(base, pack);
const opsWithin = (ops) => [].concat(ops ?? []).flatMap((op) => [op, ...opsWithin(op.then), ...opsWithin(op.else)]);
const onPlayOf = (card) => (printedData.secondPrinting.programs.get(card.catalogId) ?? []).filter((op) => op.trigger === "onPlay");
const liveKata = (predicate) => printedData.cards.find((card) => card.edition === "second-printing" && card.subtype === "Kata" && predicate(onPlayOf(card)));
/** Payoffs that resolve without a choice, so the bot's play order is the only thing under test. */
const PLAIN_PAYOFFS = new Set(["modifyAttackPower", "gainFocus", "heal", "draw"]);
const plainPayoffs = (op) => (op.then ?? []).every((step) => PLAIN_PAYOFFS.has(step.action));

// A starter Jab: a High Attack every fighter's deck holds.
const JAB = base.cards.find((card) => card.cardType === "Starter" && card.details?.Type === "Attack" && card.zone === "High").catalogId;
// "As you play this: if you have played at least 2 Attacks this turn, gain N Focus."
const gatedKataCard = liveKata((onPlay) => onPlay.length === 1 && (onPlay[0].then ?? []).length > 0 && onPlay[0].then.every((step) => step.action === "gainFocus")
  && (onPlay[0].conditions ?? []).some((condition) => condition.kind === "actualAttackCardsPlayedThisTurn" && condition.operator === ">=" && condition.value === 2));
const GATED_KATA = gatedKataCard.catalogId;
const GATED_FOCUS = onPlayOf(gatedKataCard)[0].then.reduce((total, step) => total + step.amount, 0);
// "As you play this: your next Attack this turn gets +N Power on its first strike", with no condition.
const SETUP_KATA = liveKata((onPlay) => onPlay.length > 0 && onPlay.every((op) => !(op.conditions ?? []).length && plainPayoffs(op))
  && opsWithin(onPlay).some((op) => op.action === "modifyAttackPower" && op.duration === "nextAttackThisTurnFirstStrike")).catalogId;

const gateAt = (attacks) => (op) => ({ ...op, conditions: op.conditions.map((condition) => ({ ...condition, value: attacks })) });
/** The pack with the gated Kata needing one Attack this turn instead of two. */
const oneAttackData = createSecondPrintingData(base, { ...pack, programs: { ...pack.programs, [GATED_KATA]: pack.programs[GATED_KATA].map(gateAt(1)) } });

/** A seeded table at the active seat's Yell, holding exactly `hand` and no deck; the defender has no cards to answer with. No
 * Locations: a scene's own rules or actions would change what the bot plays, and the play order is under test. */
function yellWith(data, hand) {
  const game = new SecondPrintingGame(data, { seed: 7, characters: [fighters[0], fighters[1]], table: { locations: false } });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  for (let step = 0; game.phase !== "Yell" && step < 20; step += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
  const me = game.players[game.activePlayer];
  me.focus = 0;
  // Nothing to draw, so an On Hit draw (the rewritten starter Jab's) adds no card to the play order under test.
  me.deck.length = 0;
  game.opponentOf(me).def = 0;
  for (const catalogId of hand) me.hand.push(game.cardInstance(data.byId.get(catalogId)));
  return { game, me };
}

/** Lets the Master bot run its Yell up to (not including) Hide; returns the catalog IDs it played, in order, and the
 * Focus each play gained as it resolved. */
function masterYell(game, me) {
  const policy = difficultyPolicy("master");
  const played = [], focusGained = {};
  for (let step = 0; step < 40; step += 1) {
    if (game.pendingChoice) { assert.ok(game.resolveChoice(policy.chooseChoice(game, game.pendingChoice))); continue; }
    if (game.activePlayer !== me.id || game.phase !== "Yell") break;
    const action = policy.chooseAction(game, game.getLegalActions(me.id));
    if (!["play-card", "play-attack"].includes(action.type)) break;
    const catalogId = me.hand.find((card) => card.instanceId === action.cardId).catalogId, focus = me.focus;
    assert.ok(game.applyAction(action));
    played.push(catalogId);
    focusGained[catalogId] = me.focus - focus;
  }
  return { played, focusGained };
}

/** The Focus the gated Kata gives when played with its gate shut (no Attacks yet this turn). */
function ungatedFocus() {
  const { game, me } = yellWith(printedData, [GATED_KATA]);
  const play = game.getLegalActions(me.id).find((action) => action.type === "play-card" && me.hand.some((card) => card.instanceId === action.cardId));
  const before = me.focus;
  assert.ok(play && game.applyAction(play));
  return me.focus - before;
}

test("the engine reads an attack-count gate from the program: it waits only while more Attacks would open it", () => {
  const program = pack.programs[GATED_KATA];
  assert.equal(playAwaitsMoreAttacks(program, 0), true);
  assert.equal(playAwaitsMoreAttacks(program, 1), true);
  assert.equal(playAwaitsMoreAttacks(program, 2), false, "the gate is met");
  assert.equal(playAwaitsMoreAttacks(program.map((op) => ({ ...op, conditions: [{ ...op.conditions[0], operator: "<=" }] })), 0), false, "more Attacks would close an at-most gate");
  assert.equal(playAwaitsMoreAttacks(pack.programs[SETUP_KATA], 0), false, "an unconditional play does not wait");
});

test("a yes/no \"attacked this turn\" gate waits for one Attack, like a count of at least one", () => {
  const gated = (kind, value) => [{ trigger: "onPlay", action: "conditional", target: "self", conditions: [{ kind, value }], then: [{ action: "gainFocus", target: "self", amount: 1 }] }];
  for (const kind of ["playedAnyAttackThisTurn", "attackedThisTurn", "playedAttackThisTurn"]) {
    assert.equal(playAwaitsMoreAttacks(gated(kind, true), 0), true, `${kind} true waits for an Attack`);
    assert.equal(playAwaitsMoreAttacks(gated(kind, true), 1), false, `${kind} true is met by one Attack`);
    assert.equal(playAwaitsMoreAttacks(gated(kind, false), 0), false, `${kind} false never waits`);
  }
});

test("Master plays its Attack before a Kata gated on one Attack this turn, and the Kata pays off", () => {
  const { game, me } = yellWith(oneAttackData, [GATED_KATA, JAB]);
  const kata = me.hand.find((card) => card.catalogId === GATED_KATA);
  assert.equal(game.cardWantsAttacksFirst(me, kata), true);
  const { played, focusGained } = masterYell(game, me);
  assert.deepEqual(played, [JAB, GATED_KATA]);
  assert.equal(game.cardWantsAttacksFirst(me, kata), false, "the Attack opened the gate");
  assert.equal(focusGained[GATED_KATA], ungatedFocus() + GATED_FOCUS, "the Kata's Focus without its gate, plus its gated Focus");
});

test("Master holds a two-Attack Kata until both Attacks are made", () => {
  const { game, me } = yellWith(printedData, [GATED_KATA, JAB, JAB]);
  const { played, focusGained } = masterYell(game, me);
  assert.deepEqual(played, [JAB, JAB, GATED_KATA]);
  assert.equal(focusGained[GATED_KATA], ungatedFocus() + GATED_FOCUS);
});

test("an unconditional setup Kata is still played before the Attack it boosts", () => {
  const { game, me } = yellWith(printedData, [SETUP_KATA, JAB]);
  assert.equal(game.cardWantsAttacksFirst(me, me.hand[0]), false);
  assert.deepEqual(masterYell(game, me).played, [SETUP_KATA, JAB]);
});
