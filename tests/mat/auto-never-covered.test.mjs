// Auto is never covered on the mat (lead, Dec 22; owner priority B): the scene reveal and the decision sheets cover the
// AUTO button, so each offers "Let Auto play" itself. A decision waiting on the player is answered with the engine's
// default first (defaultAnswerFor), then Auto takes the seat; a reveal on screen is dropped once Auto has it. A bout
// started on Auto from the first scene needs no tap at all.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { autoController } = await import("../../engine/seat-control.mjs");
const { defaultAnswerFor, handToAuto, personToAct } = await import("../../app/mat/auto-battle-controls.ts");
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

test("Let Auto play from a decision: the engine's default answers it, then Auto plays to the end untouched", () => {
  let session = null;
  for (let seed = 1; seed < 40 && !session; seed += 1) session = untilPlayerDecides(bout(seed));
  assert.ok(session, "a hand-played bout reaches a decision of the player's");
  const pending = session.game.pendingChoice;
  const answer = defaultAnswerFor(session, 0);
  assert.equal(answer, session.game.defaultChoice().optionId, "the default the engine gives this decision");
  assert.ok(pending.options.some((option) => option.id === answer), "one of the decision's own options");
  assert.equal(defaultAnswerFor(session, 1), null, "nothing waits on the other seat");
  assert.ok(session.choose(answer), "the mat files it");
  assert.ok(handToAuto(session, 0, "balanced"), "then Auto takes the seat");
  for (let step = 0; step < 6000 && session.game.winner === null; step += 1) {
    assert.equal(personToAct(session, 0), false, "no later decision waits on the player");
    session.stepBots(1);
  }
  assert.notEqual(session.game.winner, null);
  assert.equal(defaultAnswerFor(session, 0), null, "a finished match has nothing to answer");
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
  assert.match(table, /const answer = defaultAnswerFor\(session, HUMAN\);\s*if \(answer\) choose\(answer\);\s*setSceneReveal\(null\);\s*auto\.start\(auto\.layer\.initialStyle\);/);
});
