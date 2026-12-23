// Cards play as printed, wave 4 (docs/decisions/cards-printed-text-wins.md): per-card proof on the real engine for the
// small encodings this wave fixes and the lead's rulings it applies. Printed text wins: a limit covers what it is printed
// on, an exhaust wears an item only when the card says so, a Combo's "next Attack" is the player's own unless the card
// says it yields nothing, no unprinted exemption, a chosen opponent is chosen, "up to" may be none, and a fighter's
// scene Speed stays with that fighter.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
import { plainProgram } from "../../engine/effects/effect-compositions.mjs";
import { data as seatData, seatGame, withoutScenes } from "../helpers/seats.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack, { starters: CANONICAL_STARTERS });
const fighters = base.cards.filter((card) => card.cardType === "Character");

const JAB = "DDB-STA-CORE-003", DEFENSE = "DDB-DEF-CORE-002", BREATHING_DRILL = "DDB-STA-CORE-005";
const TWO_HAND_WEAPON = "DDB-WPN-CORE-002", ONE_HAND_WEAPON = "DDB-WPN-CORE-004", OTHER_ONE_HAND = "DDB-WPN-CORE-006";
const NIGHT_SHIFT = "DDB-KAT-CORE-009", SWAN_LAKE = "DDB-KAT-CORE-056";
const STICK_AROUND = "DDB-CMB-CORE-043", TWO_STICKS = "DDB-CMB-CORE-051", SERENITY = "DDB-CMB-CORE-052";
const PAPER_TRAIL = "DDB-CMB-PPR-004", DISCIPLINARY_PIT = "DDB-LOC-CORE-050", ROOFTOP = "DDB-LOC-CORE-038";

function newGame(table = {}) {
  const game = new SecondPrintingGame(data, { seed: 7, characters: [fighters[0], fighters[1]], table: { locations: false, ...table } });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  for (const player of game.players) game.gainMomentum(player, 1000, "test");
  return game;
}
function toYell(game) {
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
  return game.players[game.activePlayer];
}
const instance = (game, id) => game.cardInstance(game.data.byId.get(id));
const equip = (game, player, id) => { const card = instance(game, id); player.equipment.push(card); player.played.push(card); return card; };
/** Answer every pending choice: the option labelled `pick` (or with that id), else the first; defenders take the hit. */
function settle(game, pick = () => null) {
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    const wanted = pick(pending);
    const id = ["defense", "reaction", "reversal"].includes(pending.kind) ? "pass" : pending.options.some((option) => option.id === wanted) ? wanted : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
}
const useCombo = (game, player) => { const action = game.getLegalActions(player.id).find((entry) => entry.type === "activate-combo"); assert.ok(action, "the Combo is offered"); assert.ok(game.applyAction(action)); };
const playCard = (game, player, card) => { player.hand.push(card); assert.ok(game.applyAction({ type: "play-card", playerId: player.id, cardId: card.instanceId })); settle(game); };

for (const [catalogId, readyTheDraw] of [[NIGHT_SHIFT, (game, me) => game.giveStatus(game.opponentOf(me), "Wet Floor", 1)], [SWAN_LAKE, (game, me) => { me.hand = []; }]]) {
  test(`${data.byId.get(catalogId).name}: "Once per turn" is printed on the draw only, so the +1 for the next Attack comes with every play (CARDS-R1)`, () => {
    const game = newGame();
    const me = toYell(game);
    readyTheDraw(game, me);
    me.deck.push(instance(game, JAB), instance(game, JAB));
    const deck = me.deck.length;
    playCard(game, me, instance(game, catalogId));
    assert.equal(me.nextAttackPower, 1);
    assert.equal(me.deck.length, deck - 1, "drew 1");
    readyTheDraw(game, me);
    playCard(game, me, instance(game, catalogId));
    assert.equal(me.nextAttackPower, 2, "the +1 again");
    assert.equal(me.deck.length, deck - 1, "no second draw this turn");
  });
}

const WEAPON_COMBOS = [
  { catalogId: STICK_AROUND, weapons: [TWO_HAND_WEAPON] },
  { catalogId: TWO_STICKS, weapons: [ONE_HAND_WEAPON, OTHER_ONE_HAND] },
  { catalogId: SERENITY, weapons: [ONE_HAND_WEAPON] },
];
for (const { catalogId, weapons } of WEAPON_COMBOS) {
  test(`${data.byId.get(catalogId).name}: exhausting the Weapon does not wear it, as nothing printed says it does (CARDS-R2)`, () => {
    const game = newGame({ houseRules: ["durability"] });
    const me = toYell(game);
    game.slotLearnedCombo(me.id, data.byId.get(catalogId));
    const items = weapons.map((id) => equip(game, me, id));
    me.hp = me.maxHp - 5;
    const worn = [];
    game.markUse = (player, card) => worn.push(card.instanceId);
    useCombo(game, me);
    settle(game);
    assert.ok(items.every((item) => game.equipmentIsExhausted(me, item)), "exhausted");
    assert.deepEqual(worn.filter((id) => items.some((item) => item.instanceId === id)), [], "not worn");
  });
}

test("Two Sticks, No Plan: \"return up to 2 Defenses\" may return none, so an empty discard does not stop it", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(TWO_STICKS));
  const items = [equip(game, me, ONE_HAND_WEAPON), equip(game, me, OTHER_ONE_HAND)];
  me.discard = [];
  useCombo(game, me);
  settle(game);
  assert.ok(items.every((item) => game.equipmentIsExhausted(me, item)));
  assert.equal(game.sp().defenseRiders.find((entry) => entry.player === me.id)?.guard, 1, "the +1 Guard still comes");
});

test("After-Hours Disciplinary Pit prints no Boss exemption, so its program has none (CARDS-R4)", () => {
  const conditions = JSON.stringify(plainProgram(pack.programs[DISCIPLINARY_PIT]));
  assert.ok(!conditions.includes("targetIsPlayerControlled"));
});

test("Paper Trail: the Paper Cut goes to the opposing fighter the player chooses, at a table of three", () => {
  const game = withoutScenes(seatGame("standard-clash", { seed: 3, players: 3 }));
  const me = toYell(game);
  for (const player of game.players) game.gainMomentum(player, 1000, "test");
  const opponents = game.players.filter((player) => player !== me);
  const chosen = opponents.at(-1);
  game.slotLearnedCombo(me.id, seatData.byId.get(PAPER_TRAIL));
  useCombo(game, me);
  const asked = game.pendingChoice;
  assert.equal(asked?.kind, "sp-program", "the target is asked");
  settle(game, (pending) => pending.options.find((option) => String(option.id).includes(`fighter:${chosen.id}`) || option.label === chosen.name || option.label === chosen.character?.name)?.id);
  assert.equal(game.statusStacks(chosen, "Paper Cut"), 2, "on the chosen fighter");
  assert.equal(game.statusStacks(opponents[0], "Paper Cut"), 0, "not on the other");
});

test("Permit Office Rooftop Garden: the revealed Kata's +1 Speed stays with the fighter who was active, not one tagged in", () => {
  const game = seatGame("tag-team", { seed: 2, players: 2 });
  game.clearChoices();
  for (const player of game.players) player.hand = [];
  const me = game.players[0];
  me.hand.push(instance(game, BREATHING_DRILL));
  const before = game.currentSpeed(me);
  game.locationDeck = [instance(game, ROOFTOP), instance(game, ROOFTOP)];
  game.currentLocation = null;
  game.phase = "Honor";
  game.advanceAutomaticEvents();
  settle(game, (pending) => pending.playerId === me.id ? "option:0" : null);
  assert.equal(game.currentSpeed(me), before + 1, "the active fighter has +1 Speed");
  const benched = me.roster.findIndex((fighter, index) => index !== me.activeIndex && !fighter.knockedOut);
  const revealedFor = me.activeIndex;
  assert.ok(game.tag(me, benched));
  assert.equal(game.sceneSpeed(me), 0, "the tagged-in fighter does not have it");
  me.taggedThisTurn = false; // a later turn
  assert.ok(game.tag(me, revealedFor));
  assert.equal(game.sceneSpeed(me), 1, "it is back with the fighter it was given to");
});
