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
  assert.deepEqual([g.players[0].hp, g.players[0].maxHp, g.players[1].hp], [30, 30, 25]);
  assert.equal(game(upgraded(FIGHTERS[0], [perkOf("conditioning")]), [FIGHTERS[2], FIGHTERS[0]]).players[1].maxHp, 25, "the computer's seat never carries the player's track, even playing the same fighter");
  assert.equal(game(upgraded(FIGHTERS[0], [perkOf("conditioning")]), [FIGHTERS[2], FIGHTERS[1]]).players[0].maxHp, 25, "another fighter on the seat plays printed");
  assert.equal(game(upgraded(FIGHTERS[0], [perkOf("conditioning"), perkOf("conditioning-2")])).players[0].maxHp, 35, "both Conditioning levels");
});

test("a Specialty pick is an opening edge: +1 on the first Attack or the first Defense of the first two turns, or +1 Speed for two rounds", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("attack-training")]));
  const player = g.players[0];
  for (const turn of [1, 2]) { g.startTurn(player); assert.equal(player.nextAttackPower, 1, `turn ${turn}`); g.hide(player); }
  g.startTurn(player);
  assert.equal(player.nextAttackPower, 0, "two turns a match");
  const guard = game(upgraded(FIGHTERS[0], [perkOf("defense-training")]));
  const defender = guard.players[0];
  guard.startTurn(guard.players[1]);
  assert.deepEqual(perkStatuses(defender, "modifyGuard").map((status) => [status.amount, status.duration, status.expires]), [[1, "nextDefense", "endOfTurn"]], "a Guard for this turn's first Defense");
  guard.expireStatuses(defender, "endOfTurn");
  assert.equal(perkStatuses(defender, "modifyGuard").length, 0, "unused, it ends with the turn");
  guard.startTurn(guard.players[1]);
  assert.equal(perkStatuses(defender, "modifyGuard").length, 1, "the second turn has its own");
  guard.expireStatuses(defender, "endOfTurn");
  guard.startTurn(guard.players[1]);
  assert.equal(perkStatuses(defender, "modifyGuard").length, 0, "two turns a match");
  const plain = game({});
  const quick = game(upgraded(FIGHTERS[0], [perkOf("speed-training")]));
  for (const round of [1, 2]) { quick.round = round; plain.round = round; assert.equal(quick.currentSpeed(quick.players[0]), plain.currentSpeed(plain.players[0]) + 1, `round ${round}`); }
  quick.round = 3; plain.round = 3;
  assert.equal(quick.currentSpeed(quick.players[0]), plain.currentSpeed(plain.players[0]), "round 3 plays printed");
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

test("the Signature Finisher replaces the Signature Move with a stronger one: +3, once a match", () => {
  assert.equal(levelOf("signature-finisher").upgrades, "promotion");
  const g = game(upgraded(FIGHTERS[0], [perkOf("signature-finisher")]));
  const player = g.players[0];
  g.runPerks(player, "promotion");
  assert.equal(g.consumeStatuses(player, "modifyAttackPower", "nextAttack"), 3);
  g.runPerks(player, "promotion");
  assert.equal(perkStatuses(player, "modifyAttackPower").length, 0, "once a match");
});

test("Second Wind heals 3 the first time a hit leaves the fighter at a third of their HP or less, once a match", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("second-wind")]));
  const player = g.players[0];
  player.hp = Math.floor(player.maxHp / 2);
  g.runPerks(player, "afterDamage");
  assert.equal(player.hp, Math.floor(player.maxHp / 2), "not while above a third");
  player.hp = Math.floor(player.maxHp / 3);
  g.runPerks(player, "afterDamage");
  assert.equal(player.hp, Math.floor(player.maxHp / 3) + 3);
  assert.ok(g.events.some((event) => event.type === "perk" && event.player === 0 && event.action === "heal" && event.amount === 3));
  player.hp = 3;
  g.runPerks(player, "afterDamage");
  assert.equal(player.hp, 3, "once a match");
});

test("Mastery: +1 Focus at the start of each of the fighter's first two turns, and the title Legend as a stamp", () => {
  const g = game(upgraded(FIGHTERS[0], [perkOf("mastery")]));
  const player = g.players[0];
  const before = player.focus;
  for (const _ of [1, 2, 3]) g.runPerks(player, "startOfTurn");
  assert.equal(player.focus, before + 2, "the first two turns");
  assert.deepEqual(levelOf("mastery").cosmetic, { slot: "title", id: "legend", label: "Legend", stamp: true });
});

test("a level redesigned in place keeps what was bought: old ids read as the new level at the same place", () => {
  for (const [old, now] of Object.entries(rules.fighterTrack.renamed)) {
    assert.ok(levelOf(now), `${old} maps to a level that exists`);
    assert.equal(levelOf(old), undefined, `${old} is no longer a level`);
  }
  const fighter = FIGHTERS[0].catalogId;
  const at = "2026-12-18T00:00:00.000Z";
  const spends = ["conditioning", "specialty", "promotion", "field-uniform", "legend-file"].map((option) => ({ kind: "track", target: fighter, option, at }));
  assert.equal(trackLevel(cleanWorkshop({ ...emptyWorkshop(), grants: [{ source: "test", count: 9, at }], spends }), fighter), 5, "a fighter at old level 5 is at new level 5");
});
