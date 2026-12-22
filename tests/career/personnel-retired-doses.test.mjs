// Matches and replays recorded under an earlier Personnel Track still rebuild (content/fighter-upgrades.json, each
// level's `retired` doses; engine/seat-upgrades.mjs). The effects below are written out exactly as #353 (Personnel
// PR A) dealt them at the top of the track with an Attack Specialty, so a later edit of the data cannot hide a break.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";

const ability = (trigger, condition, action, amount, count) => ({ kind: "ability", trigger, condition, action, amount, limit: { per: "game", count } });
/** Personnel PR A (#353), level 10, Attack Specialty: what a match in progress or a replay of that release carries. */
const PR_A_TRACK = [
  { kind: "maxHp", amount: 5 },
  ability("startOfTurn", "always", "thisTurnAttackPower", 1, 2),
  ability("afterDamage", "hpAtOrBelowThirdMax", "heal", 3, 1),
  ability("startOfTurn", "always", "gainFocus", 1, 2),
  { kind: "maxHp", amount: 5 },
  ability("promotion", "nextAttackUnboosted", "signatureMove", 3, 1),
];
const PR_A_DEFENSE = ability("startOfAnyTurn", "nextDefenseUnguarded", "thisTurnGuard", 1, 2);
const PR_A_SPEED = { kind: "openingSpeed", amount: 1, rounds: 2 };

const setup = (effects) => ({
  mode: "quick-duel", seed: 41, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [], rulesVersion: "test", difficulty: "certified",
  table: { ...withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing"), seatUpgrades: [{ seat: 0, track: [{ character: "DDB-CHR-CORE-001", effects }], refinements: [] }] },
});

test("a match in progress under #353's doses restores and plays on exactly as it was", () => {
  const session = new EngineSession(setup(PR_A_TRACK));
  assert.equal(session.game.players[0].maxHp, 35, "both of #353's +5 Conditionings");
  session.stepBots(40);
  const restored = EngineSession.restore(session.save());
  assert.ok(restored, "the save restores instead of being lost");
  assert.deepEqual(restored.game.players.map((seat) => [seat.hp, seat.maxHp, seat.hand.length, seat.focus]), session.game.players.map((seat) => [seat.hp, seat.maxHp, seat.hand.length, seat.focus]));
});

test("#353's other Specialty doses rebuild too, and a retired dose still takes its level's place (no extra perk)", () => {
  for (const pick of [PR_A_DEFENSE, PR_A_SPEED]) assert.ok(EngineSession.restore(new EngineSession(setup([PR_A_TRACK[0], pick])).save()), JSON.stringify(pick));
  assert.throws(() => new EngineSession(setup([...PR_A_TRACK, { kind: "maxHp", amount: 5 }])), /seatUpgrades/, "a third +5 HP has no level to stand on");
});
