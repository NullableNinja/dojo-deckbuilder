// A position's Equipment (engine/positions.mjs) is in play exactly as an equipped card is: in the seat's played cards
// and its Equipment, so the game's invariants hold for the whole bout. The Quarterly Review deals the Regional
// Manager's weekly Equipment this way (app/today/quarterly-raid.ts), and found the gap (stack review P6).
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { applyPosition } from "../../engine/positions.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { agendaEncounter } from "../../engine/bosses/v3/content.mjs";

const data = await loadSecondPrintingGameData();
const WEAPON = data.cards.find((card) => card.subtype === "Weapon").catalogId;

test("a position's Equipment is in play: in the seat's played cards and its Equipment, and the invariants hold", () => {
  const game = createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama", bossRevision: 3, bossEncounters: [agendaEncounter(3)] });
  applyPosition(game, { seats: [{}, { equipment: [WEAPON] }] });
  const [equipped] = game.boss.equipment;
  assert.equal(equipped.catalogId, WEAPON);
  assert.ok(game.boss.played.includes(equipped), "equipped cards are in play");
  assert.deepEqual(game.checkInvariants(), []);
  const result = game.run({ policy: policyFor({ level: "certified" }), maxSteps: 150000 });
  assert.notEqual(result.winner, undefined, "the bout plays to the end under the invariant checks");
});
