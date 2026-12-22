// The opening scene's reveal must not hold an Auto bout at round 1 (owner bug, Dec 18: "Auto battle doesn't seem to be
// working for story mode"). The mat's reveal queue (app/mat/scene-reveal-queue.ts) is driven here by a real Auto
// session on a Locations table: what it queues is what pauses Auto on the mat (match-table.tsx `paused`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { autoController } = await import("../../engine/seat-control.mjs");
const { useSceneRevealQueue } = await import("../../app/mat/scene-reveal-queue.ts");
const { useState } = await import("react");

const TABLE = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
const boutOnAuto = (seed) => new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [0], controllers: [autoController("balanced"), null], rulesVersion: "test", table: TABLE, difficulty: "certified" });
const noChange = () => ({ opening: false, leaving: null });

/** The mat's reveal state and queue, hosted: `world` is what the mat would pass this render. */
function hostQueue(world) {
  const host = hostHook(() => {
    const state = useState(null);
    useSceneRevealQueue(state, { ...world, sceneChange: noChange, screenBusy: () => false });
    return state[0];
  });
  return { host, get reveal() { return host.current; } };
}

test("an Auto bout with an opening scene reaches round 2 with no input", () => {
  const session = boutOnAuto(11);
  assert.ok(session.game.currentLocation, "the table deals an opening scene");
  const world = { location: session.game.currentLocation, round: session.game.round, tick: 0, over: false, autoOn: true, held: false };
  const queue = hostQueue(world);
  for (let step = 0; step < 400 && session.game.round < 2 && session.game.winner === null; step += 1) {
    assert.equal(queue.reveal, null, `nothing holds Auto at round ${session.game.round}`);
    session.stepBots(1);
    Object.assign(world, { location: session.game.currentLocation, round: session.game.round, tick: world.tick + 1, over: session.game.winner !== null });
    queue.host.rerender();
  }
  assert.ok(session.game.round >= 2, "Auto played on into round 2 without a press");
});

test("a reveal queued before AUTO was pressed is dropped, and one on the mat by hand still opens", () => {
  const card = { catalogId: "DDB-LOC-TEST", name: "Test Room" };
  const world = { location: card, round: 1, tick: 0, over: false, autoOn: false, held: true };
  const queue = hostQueue(world);
  assert.equal(queue.reveal?.showing, false, "the face-off holds the screen: the opening reveal waits in the queue");

  world.autoOn = true;
  queue.host.rerender();
  assert.equal(queue.reveal, null, "AUTO pressed during the face-off: the queued reveal is dropped and Auto is not paused");

  const byHand = hostQueue({ location: card, round: 1, tick: 0, over: false, autoOn: false, held: false });
  assert.equal(byHand.reveal?.showing, true, "a player at the table still sees the scene take the stage");
});

test("the mat pauses Auto only for what the queue holds, and passes it the Auto seat", () => {
  const table = readFileSync(new URL("../../app/mat/match-table.tsx", import.meta.url), "utf8");
  assert.match(table, /useSceneRevealQueue\(sceneRevealState, \{\s*location: game\.currentLocation as MatCard \| null, round: game\.round, tick, over, autoOn,/);
  assert.match(table, /paused: facingOff \|\| packOpen \|\| Boolean\(sceneReveal\)/);
});
