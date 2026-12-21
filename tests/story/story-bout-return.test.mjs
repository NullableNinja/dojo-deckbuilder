// A Story bout handed to Auto and played in the live bout pop-up while the board is on screen (owner bug, Dec 18:
// "Auto battle doesn't seem to be working for story mode"). The board files it when the mat says a bout finished, not
// only on its next mount, and holds its modal sheets while the pop-up holds the bout (app/story/story-bout-return.ts,
// wired in app/story/story-home.tsx). These drive the board's hook with the mat's own records and events.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT, DUEL_SAVE_KEY, keepFinishedAway, clearFinishedAway } = await import("../../app/mat/auto-finished.ts");
const { noteFinishedBout } = await import("../../app/result/finished-bouts.ts");
const { useBoardBoutReturn } = await import("../../app/story/story-bout-return.ts");

const KEY = "parry-1:1343874861:11";
const sagaEvent = (id) => ({ kind: "saga", id });
/** The mat's note of a finished bout: the human (seat 0) won. */
const noted = (id) => ({ kind: "saga", id, winner: 0, human: 0, seats: [{ hp: 12, maxHp: 25 }, { hp: 0, maxHp: 16 }] });
/** The pop-up's result card record for a bout of this event. */
const card = (event) => ({ saved: { format: 2, setup: { event } }, filed: null, returnTo: null, at: "2026-12-18T19:00:00Z" });
/** The mat's saved duel: `reel` when the pop-up is playing it. */
const duel = (event, reel) => local.setItem(DUEL_SAVE_KEY, JSON.stringify({ format: 2, setup: { event }, ...(reel ? { reel: true } : {}) }));

function freshWorld() {
  for (let index = local.length - 1; index >= 0; index -= 1) local.removeItem(local.key(index));
  globalThis.window = new EventTarget();
}

test("the board takes in a bout the pop-up finished once the mat has noted its result, and not before", () => {
  freshWorld();
  let filed = 0;
  const world = { key: KEY };
  const host = hostHook(() => useBoardBoutReturn(world.key, () => { filed += 1; }));

  window.dispatchEvent(new Event(AUTO_FINISHED_EVENT));
  assert.equal(filed, 0, "a bout finished but nothing is noted for this run's bout: the board stays as it is");

  noteFinishedBout(noted("another-run:1:1"));
  keepFinishedAway(card(sagaEvent("another-run:1:1")));
  assert.equal(filed, 0, "another bout's result is not this run's");

  noteFinishedBout(noted(KEY));
  keepFinishedAway(card(sagaEvent(KEY)));
  assert.equal(filed, 1, "the pop-up finished this run's bout: the board takes it in now, once");

  world.key = null;
  host.rerender();
  keepFinishedAway(card(sagaEvent(KEY)));
  assert.equal(filed, 1, "no bout out: nothing more is taken in");
  delete globalThis.window;
});

test("the board holds while the pop-up plays its bout and until the result is put away", () => {
  freshWorld();
  const host = hostHook(() => useBoardBoutReturn(KEY, () => {}));
  assert.equal(host.current, null, "nothing in the pop-up: the board's sheets open as usual");

  duel(sagaEvent(KEY), false);
  window.dispatchEvent(new Event(LIVE_BOUT_EVENT));
  host.rerender();
  assert.equal(host.current, null, "a Story bout kept on the mat (not the pop-up's) does not hold the board");

  duel({ kind: "quick-duel", id: "q" }, true);
  window.dispatchEvent(new Event(LIVE_BOUT_EVENT));
  host.rerender();
  assert.equal(host.current, null, "another mode's bout in the pop-up does not hold Story's board");

  duel(sagaEvent(KEY), true);
  window.dispatchEvent(new Event(LIVE_BOUT_EVENT));
  host.rerender();
  assert.equal(host.current, "playing", "the pop-up plays this bout: no bout sheet offers a second launch");

  local.removeItem(DUEL_SAVE_KEY);
  noteFinishedBout(noted(KEY));
  keepFinishedAway(card(sagaEvent(KEY)));
  host.rerender();
  assert.equal(host.current, "result", "the result card is up: the board's next sheet waits so it cannot shut the pop-up out");

  clearFinishedAway();
  host.rerender();
  assert.equal(host.current, null, "Done put the result away: the board carries on");
  delete globalThis.window;
});

test("Story Mode's board wires the bout return and hands the hold to the chapter", () => {
  const home = readFileSync(new URL("../../app/story/story-home.tsx", import.meta.url), "utf8");
  assert.match(home, /const popUpHold = useBoardBoutReturn\(saga\.run\?\.bout\?\.key \?\? null, \(\) => \{ void takeStored\(\{ quiet: true \}\); \}\);/);
  assert.match(home, /popUpHold=\{popUpHold\}/);
  const play = readFileSync(new URL("../../app/story/story-play.tsx", import.meta.url), "utf8");
  assert.match(play, /const sheetsOpen = !busy && !menu && !wheel && !popUpHold;/, "every board sheet (and Autopilot) waits while the pop-up holds the bout");
});
