// Pass and play (P2-05, P2-06, P2-07): one handover per turn when defenses answer by standing orders (the default, with a
// switch back to "ask"), a real Rematch with the same fighters, and the slip remembered between visits.
import assert from "node:assert/strict";
import test from "node:test";
import { handoffSeat, rematchSetup } from "../../app/play/friend-duel.ts";
import { DEFAULT_DEFENDING, editSlip, hotseatOrders, passAndPlaySlipRecord } from "../../app/play/pass-and-play-slip.ts";
import { movesWithPlayer } from "../../app/platform/save-manifest.ts";

const human = () => true;
const game = (pending, extra = {}) => ({ winner: null, phase: "Yell", activePlayer: 0, pendingChoice: pending, ...extra });
const defense = { playerId: 1, kind: "defense", options: [] };

test("pass and play defends by standing orders unless the players switch back to asking", () => {
  assert.equal(DEFAULT_DEFENDING, "auto");
  assert.deepEqual(hotseatOrders(DEFAULT_DEFENDING), ["auto", "auto"]);
  assert.deepEqual(hotseatOrders("ask"), ["ask", "ask"]);
});

test("with standing orders the phone stays with the attacker for a defense; asking hands it to the defender", () => {
  assert.equal(handoffSeat(game(defense), 0, human, ["auto", "auto"]), null);
  assert.equal(handoffSeat(game({ ...defense, kind: "reversal" }), 0, human, ["auto", "auto"]), null);
  assert.equal(handoffSeat(game(defense), 0, human, ["ask", "ask"]), 1);
});

test("at the turn's end the phone goes to the other player in both modes", () => {
  const turnEnd = game(null, { activePlayer: 1, phase: "Initiate" });
  assert.equal(handoffSeat(turnEnd, 0, human, ["auto", "auto"]), 1);
  assert.equal(handoffSeat(turnEnd, 0, human, ["ask", "ask"]), 1);
  assert.equal(handoffSeat(game(null), 0, human, ["auto", "auto"]), null, "the holder's own turn keeps the phone");
  assert.equal(handoffSeat(game(null, { winner: 0 }), 0, human, ["auto", "auto"]), null, "a finished match hands nothing over");
  assert.equal(handoffSeat(game({ ...defense, kind: "decision" }), 0, human, ["auto", "auto"]), 1, "a decision that is not a defense window is the defender's own");
});

test("a rematch keeps the fighters, names and table and deals a new seed and match id", () => {
  const setup = { mode: "quick-duel", seed: 11, fighters: ["A", "B"], humanSeats: [0, 1], rulesVersion: "r", table: { tempo: true, houseRules: ["escalate"] }, event: { kind: "hotseat", id: "old1" }, edition: "second-printing", tableRevision: 3 };
  const next = rematchSetup(setup, 42, "new1");
  assert.deepEqual(next, { ...setup, seed: 42, event: { kind: "hotseat", id: "new1" } });
  assert.equal(setup.seed, 11, "the finished setup is not changed");
});

test("the pass-and-play slip round-trips and refuses unknown fighters and over-long names", () => {
  const data = new Map();
  const store = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
  const slip = { version: 1, names: ["Morgan", ""], fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012"], escalate: true, defending: "ask" };
  assert.equal(passAndPlaySlipRecord.read(store), null);
  passAndPlaySlipRecord.write(slip, store);
  assert.deepEqual(passAndPlaySlipRecord.read(store), slip);
  passAndPlaySlipRecord.write({ ...slip, fighters: ["NOT-A-FIGHTER", "DDB-CHR-CORE-012"] }, store);
  assert.equal(passAndPlaySlipRecord.read(store), null);
  passAndPlaySlipRecord.write({ ...slip, names: ["x".repeat(25), ""] }, store);
  assert.equal(passAndPlaySlipRecord.read(store), null);
  passAndPlaySlipRecord.write({ ...slip, defending: "steal" }, store);
  assert.equal(passAndPlaySlipRecord.read(store), null);
});

test("the slip is kept as the friends edit it, before Start duel (P2-07: type Bea, go Home, come back)", () => {
  const data = new Map();
  const store = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
  const slip = { version: 1, names: ["Morgan", ""], fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012"], escalate: false, defending: "auto" };
  const typed = editSlip(slip, { names: ["Morgan", "Bea"] }, store);
  assert.deepEqual(typed.names, ["Morgan", "Bea"]);
  assert.deepEqual(passAndPlaySlipRecord.read(store), typed, "the name is stored as it is typed");
  const handed = editSlip(typed, { defending: "ask" }, store);
  assert.deepEqual(passAndPlaySlipRecord.read(store), { ...slip, names: ["Morgan", "Bea"], defending: "ask" }, "the Defending choice is stored with the name");
  assert.equal(handed.defending, "ask");
  assert.equal(slip.names[1], "", "the earlier slip is not changed");
});

test("the slip belongs to the player, so a friend's name never shows to the next account on the device", () => {
  assert.equal(movesWithPlayer("paper-fu-pass-and-play-slip-v1"), true);
});
