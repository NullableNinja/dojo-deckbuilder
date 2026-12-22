// Auto is never covered on the mat (lead, Dec 22; owner priority B): the scene reveal and the decision sheets cover the
// AUTO button, so each offers "Let Auto play" itself. Auto takes the seat and answers a decision waiting on the player
// with its own judgement, exactly as if it had held the seat from the start; a reveal on screen is dropped once Auto
// has it. A bout started on Auto from the first scene needs no tap at all.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { autoController } = await import("../../engine/seat-control.mjs");
const { handToAuto, personToAct } = await import("../../app/mat/auto-battle-controls.ts");
const { AUTO_STYLES } = await import("../../app/mat/auto-styles.ts");
const { controllerPolicies } = await import("../../engine/seat-control.mjs");
const { cloneGame } = await import("../../engine/game-clone.mjs");
const { useSceneRevealQueue } = await import("../../app/mat/scene-reveal-queue.ts");
const { useState } = await import("react");

const TABLE = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"];
const bout = (seed, controllers = [null, null]) => new EngineSession({ mode: "quick-duel", seed, fighters: FIGHTERS, humanSeats: [0], controllers, rulesVersion: "test", table: TABLE, difficulty: "certified" });

/** Plays the person's seat by hand (its legal default) until a decision waits on it; null if none comes. */
function untilPlayerDecides(session) {
  for (let step = 0; step < 2000 && session.game.winner === null; step += 1) {
    if (session.game.pendingChoice?.playerId === 0) return session;
    if (session.waitingOn() === 0) session.act(session.game.defaultAction(session.legalFor(0)));
    else session.stepBots(1);
  }
  return null;
}

test("a bout on Auto from the first scene plays to its end with no tap: no reveal queued, nothing waits on the player", () => {
  const session = bout(11, [autoController("balanced"), null]);
  assert.ok(session.game.currentLocation, "the table deals an opening scene");
  const world = { location: session.game.currentLocation, round: session.game.round, tick: 0, over: false, autoOn: true, held: false };
  const queue = hostHook(() => { const state = useState(null); useSceneRevealQueue(state, { ...world, sceneChange: () => ({ opening: false, leaving: null }), screenBusy: () => false }); return state[0]; });
  for (let step = 0; step < 6000 && session.game.winner === null; step += 1) {
    assert.equal(queue.current, null, `no reveal at round ${session.game.round}`);
    assert.equal(personToAct(session, 0), false, `nothing waits on the player at round ${session.game.round}`);
    session.stepBots(1);
    Object.assign(world, { location: session.game.currentLocation, round: session.game.round, tick: world.tick + 1, over: session.game.winner !== null });
    queue.rerender();
  }
  assert.notEqual(session.game.winner, null, "the bout ended with no input");
});

test("Let Auto play from a decision: Auto answers it with its own judgement, then plays to the end untouched", () => {
  let session = null;
  for (let seed = 1; seed < 40 && !session; seed += 1) session = untilPlayerDecides(bout(seed));
  assert.ok(session, "a hand-played bout reaches a decision of the player's");
  // What Auto, holding the seat from the start, would answer here (read on a copy, as the mat's preview does).
  const policy = controllerPolicies({ computer: null, styles: AUTO_STYLES })({ kind: "auto", style: "balanced" });
  const copy = cloneGame(session.game);
  copy.events = session.game.events.slice();
  if (session.game.shuffleStats) copy.shuffleStats = structuredClone(session.game.shuffleStats);
  const autosAnswer = policy.chooseChoice(copy, copy.pendingChoice).optionId;
  const decided = session.decisions.length;

  assert.ok(handToAuto(session, 0, "balanced"), "Auto takes the seat with the decision still open");
  assert.equal(personToAct(session, 0), false, "the decision is no longer the player's");
  session.stepBots(1);
  const answered = session.decisions[decided];
  assert.equal(answered?.kind, "choice");
  assert.equal(answered.optionId, autosAnswer, "Auto's own answer, the one it gives holding the seat from the start");
  for (let step = 0; step < 6000 && session.game.winner === null; step += 1) {
    assert.equal(personToAct(session, 0), false, "no later decision waits on the player");
    session.stepBots(1);
  }
  assert.notEqual(session.game.winner, null);
});

test("a reveal on screen is dropped once Auto has the seat; one queued during the face-off too", () => {
  const card = { catalogId: "DDB-LOC-TEST", name: "Test Room" };
  const world = { location: card, round: 1, tick: 0, over: false, autoOn: false, held: false };
  const queue = hostHook(() => { const state = useState(null); useSceneRevealQueue(state, { ...world, sceneChange: () => ({ opening: true, leaving: null }), screenBusy: () => false }); return state[0]; });
  assert.equal(queue.current?.showing, true, "by hand, the scene takes the stage");
  world.autoOn = true;
  queue.rerender();
  assert.equal(queue.current, null, "Let Auto play: the reveal goes, the scene stays in the log and the chip");
});

test("the reveal, the choice sheet and the Combo draft each offer Let Auto play from the mat", () => {
  const table = readFileSync(new URL("../../app/mat/match-table.tsx", import.meta.url), "utf8");
  assert.equal((table.match(/onAuto=\{autoFromHere\}/g) ?? []).length, 3, "SceneReveal, ComboOfferSheet and ChoiceDialog");
  assert.match(table, /const autoFromHere = auto\.allowed && !autoOn && !over \? \(\) => \{ setSceneReveal\(null\); auto\.start\(auto\.layer\.initialStyle, "play"\); \} : undefined;/, "nothing is answered for the player: Auto decides, and it plays on here (never a leave sheet's hand-off)");
});
