// The seeded lock positions (tests/fixtures/mat-lock-positions.mjs) reach their locks on the real engine, so the lock
// shots (scripts/probes/lock-shots.mjs) always show what they claim: STAPLED HIGH after the Jab is blocked, and ATTACKS
// DONE on every Attack after the Combo. The launch is a practice event (it opens on a save where the Card Forge is
// open, as the shots harness's veteran save is; on a sealed save the guard drops it and its position).
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { handReasons } from "../../app/mat/why-chip.ts";
import { lockLaunch, lockSetup } from "../fixtures/mat-lock-positions.mjs";

/** The position, played to the human's Yell. */
function atYell(name) {
  const session = new EngineSession(lockSetup(name));
  session.stepBots();
  assert.ok(session.act(session.legalFor(0).find((action) => action.type === "pass")));
  session.stepBots();
  assert.equal(session.game.phase, "Yell");
  return session;
}
const reasons = (session) => session.game.players[0].hand.map((card) => handReasons(session.game, 0)(card.instanceId));

test("staple: the Basic Jab is blocked by Pinning Stance and the Shin Kick is STAPLED HIGH", () => {
  const session = atYell("staple");
  const jab = session.legalFor(0).find((action) => action.type === "play-attack" && session.game.players[0].hand.find((card) => card.instanceId === action.cardId)?.catalogId === "DDB-STA-CORE-003");
  assert.ok(session.act(jab));
  session.stepBots();
  assert.deepEqual(reasons(session), [{ kind: "stapled", zone: "High" }]);
});

test("combo: Weaponized Serenity is offered, and after it every Attack in hand is ATTACKS DONE", () => {
  const session = atYell("combo");
  const combo = session.legalFor(0).find((action) => action.type === "activate-combo");
  assert.ok(combo, "the Combo is offered on a full meter with a Weapon equipped");
  assert.ok(session.act(combo));
  session.stepBots();
  const after = reasons(session);
  assert.equal(after.length, 3);
  for (const reason of after) assert.deepEqual({ ...reason, sourceName: undefined }, { kind: "restricted", action: "playAttack", source: "DDB-CMB-CORE-052", until: "thisTurnEnd", sourceName: undefined });
});

test("the launch is a practice event of a kind the guard knows, carrying its position", () => {
  const launch = lockLaunch("staple");
  assert.equal(launch.event.kind, "forge");
  assert.equal(launch.event.practice, true, "pays nothing");
  assert.deepEqual(launch.position, lockSetup("staple").position);
});
