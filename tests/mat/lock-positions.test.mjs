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

// ---------- The lock notice, stepped through real sessions ----------

import { watchStep } from "../../app/mat/use-lock-notice.ts";

/** What the mat passes the watcher at a render (app/mat/match-table.tsx), read from the session. */
const look = (session, auto = false) => {
  const game = session.game;
  return { hand: game.players[0].hand, why: handReasons(game, 0), ownTurn: game.winner === null && !auto && game.activePlayer === 0, acting: !game.pendingChoice, quiet: false };
};
/** Feed every state a decision passes through to the watcher, as renders do; collect the lines it posts. */
function watchThrough(session, decide, state) {
  const lines = [];
  const see = () => { const step = watchStep(state.last, look(session, state.auto)); state.last = step.last; if (step.line) lines.push(step.line); };
  see();
  decide();
  see();
  for (let guard = 0; guard < 40; guard += 1) {
    const pending = session.game.pendingChoice;
    if (pending?.playerId === 0) { assert.ok(session.choose(pending.options[0].id)); see(); continue; }
    if (pending || session.game.activePlayer !== 0) { session.stepBots(); see(); if (session.game.activePlayer !== 0 || !session.game.pendingChoice) break; continue; }
    break;
  }
  return lines;
}

test("the notice posts when the lock lands after the opponent's Defense (Stapled), not only on a direct lock", () => {
  const session = atYell("staple");
  const jab = session.legalFor(0).find((action) => action.type === "play-attack" && session.game.players[0].hand.find((card) => card.instanceId === action.cardId)?.catalogId === "DDB-STA-CORE-003");
  const lines = watchThrough(session, () => assert.ok(session.act(jab)), { last: null });
  assert.deepEqual(lines, ["Stapled to High: only a High Attack can be played (1 locked)."]);
});

test("the notice posts after a Combo whose Attack goes through a Defense first (Swan Song)", () => {
  const session = atYell("swan");
  const combo = session.legalFor(0).find((action) => action.type === "activate-combo");
  assert.ok(combo, "Swan Song is offered");
  const lines = watchThrough(session, () => assert.ok(session.act(combo)), { last: null });
  assert.equal(lines.length, 1, `one line, got ${JSON.stringify(lines)}`);
  assert.match(lines[0], /^Swan Song: no more Attacks this Yell \(\d in hand\)\.$/);
});

test("the notice posts for a Combo that locks at once (Weaponized Serenity)", () => {
  const session = atYell("combo");
  const lines = watchThrough(session, () => assert.ok(session.act(session.legalFor(0).find((action) => action.type === "activate-combo"))), { last: null });
  assert.deepEqual(lines, ["Weaponized Serenity: no more Attacks this Yell (3 in hand)."]);
});

test("Auto taking the seat forgets the hand: no stale notice when the player takes it back", () => {
  const session = atYell("combo");
  const state = { last: null, auto: false };
  state.last = watchStep(state.last, look(session)).last;
  assert.ok(state.last);
  state.auto = true;
  assert.ok(session.act(session.legalFor(0).find((action) => action.type === "activate-combo")));
  state.last = watchStep(state.last, look(session, true)).last;
  assert.equal(state.last, null, "Auto's turn resets the comparison");
  state.auto = false;
  const step = watchStep(state.last, look(session));
  assert.equal(step.line, null, "the first look after Auto posts nothing");
});
