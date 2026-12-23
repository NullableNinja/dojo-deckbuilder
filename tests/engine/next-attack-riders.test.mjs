// "Your next Attack this turn gets +N", granted as an Attack is declared ("As you play this"): the bonus is for the
// next Attack, never the one being declared, and it ends at the Hide if no Attack takes it. Per-card proof for every
// card whose program grants it at declaration (Emergency Exit Elbow, Slip Sweep), on the real engine.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
// The canonical starters keep the follow-up Attack plain (a Power 2 Jab with no effect), so only the card under test acts.
const data = createSecondPrintingData(base, pack, { starters: CANONICAL_STARTERS });
const fighters = base.cards.filter((card) => card.cardType === "Character");
const PLAIN_JAB = "DDB-STA-CORE-003";
const NEXT_ATTACK = "Next Attack";

function newGame(seed) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]] });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  return game;
}
function toYell(game) {
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  return game.players[game.activePlayer];
}
const give = (game, seat, catalogId) => { const card = game.cardInstance(data.byId.get(catalogId)); game.players[seat].hand.push(card); return card; };
/** Play an Attack; the defender takes it, and a program question takes the option whose label contains `pick`. */
function attack(game, card, pick = "") {
  assert.ok(game.applyAction({ type: "play-attack", playerId: game.activePlayer, cardId: card.instanceId }));
  for (let guard = 0; game.pendingChoice && guard < 20; guard += 1) {
    const { kind, options } = game.pendingChoice;
    const chosen = ["defense", "reaction"].includes(kind) ? options.find((option) => option.id === "pass") : options.find((option) => pick && String(option.label ?? "").includes(pick)) ?? options[0];
    assert.ok(game.resolveChoice({ optionId: chosen.id }), `choice ${kind}`);
  }
  return [...game.events].reverse().find((event) => event.type === "attack");
}
const nextAttackPart = (strike) => strike.breakdown?.attackParts?.find((part) => part.label === NEXT_ATTACK)?.value ?? 0;

const CARDS = [
  { catalogId: "DDB-ATK-CORE-021", name: "Emergency Exit Elbow", bonus: 1, pick: "" },
  { catalogId: "DDB-ATK-PPR-006", name: "Slip Sweep", bonus: 2, pick: "next Attack" },
];

for (const { catalogId, name, bonus, pick } of CARDS) {
  test(`${name}: the declared Attack does not take its own "next Attack" +${bonus}; the next Attack this turn does`, () => {
    const game = newGame(41);
    const me = toYell(game);
    const own = attack(game, give(game, me.id, catalogId), pick);
    assert.equal(nextAttackPart(own), 0, "the Attack being declared is not its own next Attack");
    const next = attack(game, give(game, me.id, PLAIN_JAB));
    assert.equal(nextAttackPart(next), bonus, "the next Attack this turn gets it on its first strike");
    assert.equal(me.nextAttackPower, 0);
    assert.equal(game.sp().riders.filter((rider) => rider.player === me.id).length, 0, "taken once");
  });

  test(`${name}: an unused "next Attack this turn" bonus is gone at the Hide`, () => {
    const game = newGame(42);
    const me = toYell(game);
    attack(game, give(game, me.id, catalogId), pick);
    game.hide(me);
    assert.equal(me.nextAttackPower, 0);
    assert.equal(game.sp().riders.filter((rider) => rider.player === me.id).length, 0, "ended with the turn");
  });
}
