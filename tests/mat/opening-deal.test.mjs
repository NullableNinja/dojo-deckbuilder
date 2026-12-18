// The basic table's deal: seat 0's opening hand holds an Attack. The seed is picked by trial (seed, seed + 1, …) with
// no engine change, and the chosen seed is stored on the setup, so a save, a resume and a replay rebuild the same game.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { isAttackCard } from "../../app/mat/card-kind.ts";
import { playableOpeningSeed } from "../../app/mat/opening-deal.ts";
import { matSetup, newMatSession } from "../../app/mat/mat-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { NEWCOMER_TABLE, withBasicTable } from "../../app/play/basic-table.ts";

const fighters = ["DDB-CHR-CORE-030", "DDB-CHR-CORE-008"];
const table = withBasicTable(withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing"), { fighterId: fighters[0], opponentId: fighters[1], basicTable: true });
const defaults = { rulesVersion: "test", table, difficulty: "student" };
const setupFor = (seed) => matSetup({ fighterId: fighters[0], opponentId: fighters[1], seed }, defaults);
const needs = NEWCOMER_TABLE.openingHand;
const hasAttack = (session) => session.game.players[0].hand.some(isAttackCard);

test("every basic-table deal for seeds 1 to 300 opens with an Attack in seat 0's hand", () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    const chosen = playableOpeningSeed(setupFor(seed), needs);
    assert.ok(hasAttack(new EngineSession(setupFor(chosen))), `seed ${seed} → ${chosen}`);
  }
});

test("a deal that already opens with an Attack keeps its seed, and the pick is deterministic", () => {
  const ordinary = [1, 2, 3, 4, 5].find((seed) => hasAttack(new EngineSession(setupFor(seed))));
  assert.equal(playableOpeningSeed(setupFor(ordinary), needs), ordinary);
  assert.equal(playableOpeningSeed(setupFor(6), needs), playableOpeningSeed(setupFor(6), needs));
});

test("a basic-table session stores the chosen seed, and its save and replay rebuild the same game", () => {
  const session = newMatSession({ fighterId: fighters[0], opponentId: fighters[1], basicTable: true }, { ...defaults, player: "" });
  assert.ok(hasAttack(session));
  for (let beat = 0; beat < 80 && !session.over; beat += 1) {
    if (!session.humanToAct()) { session.stepBots(); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  assert.ok(session.decisions.length > 10);
  const saved = JSON.parse(JSON.stringify(session.save()));
  assert.equal(saved.setup.seed, session.setup.seed);
  assert.equal(saved.setup.table.learnedCombos, "off");
  const restored = EngineSession.restore(saved);
  const snapshot = (game) => JSON.stringify({ round: game.round, phase: game.phase, players: game.players.map((seat) => [seat.hp, seat.focus, seat.hand.map((card) => card.instanceId), seat.deck.map((card) => card.instanceId)]) });
  assert.equal(snapshot(restored.game), snapshot(session.game));
  assert.deepEqual(new EngineSession(saved.setup).game.players[0].hand.map((card) => card.instanceId), new EngineSession(setupFor(saved.setup.seed)).game.players[0].hand.map((card) => card.instanceId));
});
