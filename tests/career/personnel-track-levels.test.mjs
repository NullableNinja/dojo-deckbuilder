// The Personnel Track's levels in play (content/fighter-upgrades.json, engine/seat-upgrades.mjs): what each level's
// perk does at the table, on the seat that carries it only, and how a save filed under an old level id keeps its
// levels (docs/decisions/gold-stars/personnel-track-v2.md). The fairness rule, the wallet and the sizes are in
// tests/career/fighter-upgrades.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { cleanWorkshop, emptyWorkshop, trackLevel } from "../../app/forge/workshop.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const data = createSecondPrintingData(await loadGameData(), { cards: read("../../content/editions/second-printing/cards.json").cards, programs: read("../../content/editions/second-printing/effects.json").programs, statuses: read("../../content/editions/second-printing/statuses.json") });
const rules = data.upgrades;
const FIGHTERS = data.cards.filter((card) => card.cardType === "Character");
const LEVELS = [...rules.fighterTrack.levels].sort((left, right) => left.level - right.level);
const levelOf = (id) => LEVELS.find((level) => level.id === id);
/** A perk by its level's id, or by a Specialty pick's id. */
const perkOf = (id) => levelOf(id)?.effect ?? LEVELS.flatMap((level) => level.choices ?? []).find((choice) => choice.id === id).effect;
/** A table whose seat 0 carries these perks for `fighter`. */
const upgraded = (fighter, perks) => ({ seatUpgrades: [{ seat: 0, track: [{ character: fighter.catalogId, effects: perks }], refinements: [] }] });
const game = (table, characters = [FIGHTERS[0], FIGHTERS[1]], seed = 7) => new SecondPrintingGame(data, { seed, characters, table });
const perkStatuses = (player, action) => player.statuses.filter((status) => status.sourceId === "perk" && status.action === action);

test("Conditioning perks add their max HP to the fighter on its seat only, and add up", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("conditioning")]));
  assert.deepEqual([g.players[0].hp, g.players[0].maxHp, g.players[1].hp], [25 + perkOf("conditioning").amount, 25 + perkOf("conditioning").amount, 25]);
  assert.equal(game(upgraded(FIGHTERS[0], [perkOf("conditioning")]), [FIGHTERS[2], FIGHTERS[0]]).players[1].maxHp, 25, "the computer's seat never carries the player's track, even playing the same fighter");
  assert.equal(game(upgraded(FIGHTERS[0], [perkOf("conditioning")]), [FIGHTERS[2], FIGHTERS[1]]).players[0].maxHp, 25, "another fighter on the seat plays printed");
  assert.equal(game(upgraded(FIGHTERS[0], [perkOf("conditioning"), perkOf("deep-conditioning")])).players[0].maxHp, 25 + perkOf("conditioning").amount + perkOf("deep-conditioning").amount, "both Conditioning levels");
});

test("a Specialty pick is an opening edge: +1 on the first Attack, or a Guard on the first Defense of the opponent's first turn, or +1 Speed in the first round", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("attack-training")]));
  const player = g.players[0];
  for (const turn of [1]) { g.startTurn(player); assert.equal(player.nextAttackPower, 1, `turn ${turn}`); g.hide(player); }
  g.startTurn(player);
  assert.equal(player.nextAttackPower, 0, "once a match");
  const guard = game(upgraded(FIGHTERS[0], [perkOf("defense-training")]));
  const defender = guard.players[0];
  // Acting first, the fighter's own turn passes without it: it waits for the opponent's first turn, when they defend.
  guard.activePlayer = 0; guard.startTurn(defender);
  assert.equal(perkStatuses(defender, "modifyGuard").length, 0, "not on their own turn");
  guard.activePlayer = 1; guard.startTurn(guard.players[1]);
  assert.deepEqual(perkStatuses(defender, "modifyGuard").map((status) => [status.amount, status.duration, status.expires]), [[1, "nextDefense", "endOfTurn"]], "a Guard for the opponent's first turn");
  guard.expireStatuses(defender, "endOfTurn");
  assert.equal(perkStatuses(defender, "modifyGuard").length, 0, "unused, it ends with the turn");
  guard.startTurn(guard.players[1]);
  assert.equal(perkStatuses(defender, "modifyGuard").length, 0, "one turn a match");
  const plain = game({});
  const quick = game(upgraded(FIGHTERS[0], [perkOf("speed-training")]));
  for (const round of [1]) { quick.round = round; plain.round = round; assert.equal(quick.currentSpeed(quick.players[0]), plain.currentSpeed(plain.players[0]) + 1, `round ${round}`); }
  quick.round = 2; plain.round = 2;
  assert.equal(quick.currentSpeed(quick.players[0]), plain.currentSpeed(plain.players[0]), "round 2 plays printed");
});

test("the Signature Move: a Belt promotion readies +2 on the next Attack, once a match, and it announces itself when it lands", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("promotion")]));
  const player = g.players[0];
  g.runPerks(player, "promotion");
  assert.deepEqual(perkStatuses(player, "modifyAttackPower").map((status) => [status.amount, status.duration, status.announce]), [[2, "nextAttack", "signatureMove"]]);
  assert.ok(g.events.some((event) => event.type === "perk" && event.player === 0 && event.action === "signatureMove" && event.amount === 2), "the fight log hears it ready");
  assert.equal(g.consumeStatuses(player, "modifyAttackPower", "nextAttack"), 2, "the next Attack takes it");
  assert.ok(g.events.some((event) => event.type === "perk-landed" && event.player === 0 && event.action === "signatureMove" && event.amount === 2), "and the mat hears it land");
  g.runPerks(player, "promotion");
  assert.equal(perkStatuses(player, "modifyAttackPower").length, 0, "once a match");
});

test("the Signature Finisher replaces the Signature Move: +3, once a match, and unblockable at a third of the opponent's HP", () => {
  assert.equal(levelOf("signature-finisher").upgrades, "promotion");
  const g = game(upgraded(FIGHTERS[0], [perkOf("signature-finisher")]));
  const player = g.players[0];
  g.runPerks(player, "promotion");
  assert.deepEqual(perkStatuses(player, "modifyAttackPower").map((status) => status.mark), ["unblockable-below-third"], "the strike carries the unblockable mark");
  assert.equal(g.consumeStatuses(player, "modifyAttackPower", "nextAttack"), 3);
  g.runPerks(player, "promotion");
  assert.equal(perkStatuses(player, "modifyAttackPower").length, 0, "once a match");
});

test("Second Wind heals 2 the first time a hit leaves the fighter at a third of their HP or less, once a match", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("second-wind")]));
  const player = g.players[0];
  player.hp = Math.floor(player.maxHp / 2);
  g.runPerks(player, "afterDamage");
  assert.equal(player.hp, Math.floor(player.maxHp / 2), "not while above a third");
  player.hp = Math.floor(player.maxHp / 3);
  g.runPerks(player, "afterDamage");
  assert.equal(player.hp, Math.floor(player.maxHp / 3) + 2);
  assert.ok(g.events.some((event) => event.type === "perk" && event.player === 0 && event.action === "heal" && event.amount === 2));
  player.hp = 3;
  g.runPerks(player, "afterDamage");
  assert.equal(player.hp, 3, "once a match");
});

test("Mastery: +1 Focus at the start of the fighter's first turn, and the title Legend as a stamp", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("mastery")]));
  const player = g.players[0];
  const before = player.focus;
  for (const _ of [1, 2]) g.runPerks(player, "startOfTurn");
  assert.equal(player.focus, before + 1, "the first turn only");
  assert.deepEqual(levelOf("mastery").cosmetic, { slot: "title", id: "legend", label: "Legend", stamp: true });
});

test("a level redesigned in place keeps what was bought: old ids read as the new level at the same place", () => {
  for (const [old, now] of Object.entries(rules.fighterTrack.renamed)) {
    assert.ok(levelOf(now), `${old} maps to a level that exists`);
    assert.equal(levelOf(old), undefined, `${old} is no longer a level`);
  }
  const fighter = FIGHTERS[0].catalogId;
  const at = "2026-12-18T00:00:00.000Z";
  const old = ["conditioning", "specialty", "promotion", "field-uniform", "legend-file", "conditioning-2", "brass-nameplate", "signature-finisher", "dress-uniform", "black-folder"];
  const spends = old.map((option) => ({ kind: "track", target: fighter, option, at }));
  assert.equal(trackLevel(cleanWorkshop({ ...emptyWorkshop(), grants: [{ source: "test", count: 20, at }], spends }), fighter), 10, "a fighter at the old top is at the new top");
  assert.equal(trackLevel(cleanWorkshop({ ...emptyWorkshop(), grants: [{ source: "test", count: 20, at }], spends: spends.slice(0, 5) }), fighter), 5, "old level 5 is new level 5");
});

test("Field Prep: at the start of the first turn the fighter may send up to its amount of cards under the deck for fresh draws", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("field-prep")]));
  const player = g.players[0];
  const size = player.hand.length;
  const amount = perkOf("field-prep").amount;
  g.runPerks(player, "startOfTurn");
  for (let card = 1; card <= amount; card += 1) {
    assert.equal(g.pendingChoice?.kind, "field-prep", `card ${card} is offered`);
    assert.equal(g.pendingChoice.options[0].id, "done", "keeping the hand is the first option");
    const first = player.hand[0];
    assert.ok(g.resolveChoice({ optionId: first.instanceId }));
    assert.equal(player.deck[0], first, "the card goes under the deck");
    assert.equal(player.hand.length, size, "and a fresh card replaces it");
  }
  assert.equal(g.pendingChoice, null, `${amount} cards a match at most`);
  g.runPerks(player, "startOfTurn");
  assert.equal(g.pendingChoice, null, "once a match");
});

test("Last Stand: the hit that would knock the fighter out leaves them at 1 HP, once a match", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("last-stand")]));
  const player = g.players[0];
  player.hp = 4;
  assert.equal(g.lastStand(player, 2), 2, "a hit that leaves HP is untouched");
  assert.equal(g.lastStand(player, 9), 3, "a knockout leaves 1 HP");
  assert.ok(g.events.some((event) => event.type === "perk" && event.player === 0 && event.action === "surviveAtOne"));
  player.hp = 1;
  assert.equal(g.lastStand(player, 5), 5, "once a match");
  assert.equal(game({}).lastStand(game({}).players[0], 99), 99, "a fighter without it falls");
});

test("Read the Room shows the opponent's strongest Attack in hand at the start of their turn, and only then", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("read-the-room")]));
  const [player, opponent] = g.players;
  g.activePlayer = opponent.id;
  g.runPerks(player, "startOfAnyTurn");
  const read = g.events.filter((event) => event.type === "perk-read" && event.player === 0);
  assert.equal(read.length, 1);
  const attacks = opponent.hand.filter((card) => card.subtype === "Attack");
  if (attacks.length) assert.ok(attacks.some((card) => card.catalogId === read[0].card), "it names an Attack the opponent holds");
  else assert.equal(read[0].card, null);
  g.activePlayer = player.id;
  g.runPerks(player, "startOfAnyTurn");
  assert.equal(g.events.filter((event) => event.type === "perk-read").length, 1, "not on the fighter's own turn");
});

