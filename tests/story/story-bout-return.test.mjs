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
const { dropReelMark } = await import("../../app/mat/duel-save.ts");
const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { noteFinishedBout } = await import("../../app/result/finished-bouts.ts");
const { useBoardBoutReturn } = await import("../../app/story/story-bout-return.ts");

/** A run of chapter parry-1 on seed 1343874861 with 11 actions, and (unless `bout` is null) its bout out at step 11. */
const RUN = (bout = { key: "parry-1:1343874861:11" }) => ({ chapterId: "parry-1", seed: 1343874861, actions: Array.from({ length: 11 }, () => ({ type: "roll" })), bout });
const KEY = RUN().bout.key;
const sagaEvent = (id) => ({ kind: "saga", id });
/** The mat's note of a finished bout: the human (seat 0) won. */
const noted = (id) => ({ kind: "saga", id, winner: 0, human: 0, seats: [{ hp: 12, maxHp: 25 }, { hp: 0, maxHp: 16 }] });
/** The pop-up's result card record for a bout of this event. */
const card = (event) => ({ saved: { format: 2, setup: { event } }, filed: null, returnTo: null, at: "2026-12-18T19:00:00Z" });
/** The mat's saved duel: `reel` when the pop-up is playing it. */
const duel = (event, reel) => local.setItem(DUEL_SAVE_KEY, JSON.stringify({ format: 2, setup: { event }, ...(reel ? { reel: true } : {}) }));
const tell = (name) => window.dispatchEvent(new Event(name));

function freshWorld() {
  for (let index = local.length - 1; index >= 0; index -= 1) local.removeItem(local.key(index));
  globalThis.window = new EventTarget();
}

/** The board's hook for this `world.run`; `filed` counts the times it took a finished bout in. */
function hostBoard(world) {
  const counts = { filed: 0 };
  const host = hostHook(() => useBoardBoutReturn(world.run, () => { counts.filed += 1; }));
  return { host, counts };
}

test("the board takes in a bout the pop-up finished once the mat has noted its result, and not before", () => {
  freshWorld();
  const world = { run: RUN() };
  const { host, counts } = hostBoard(world);

  tell(AUTO_FINISHED_EVENT);
  assert.equal(counts.filed, 0, "a bout finished but nothing is noted for this run's bout: the board stays as it is");

  noteFinishedBout(noted("another-run:1:1"));
  keepFinishedAway(card(sagaEvent("another-run:1:1")));
  assert.equal(counts.filed, 0, "another bout's result is not this run's");

  noteFinishedBout(noted(KEY));
  keepFinishedAway(card(sagaEvent(KEY)));
  assert.equal(counts.filed, 1, "the pop-up finished this run's bout: the board takes it in now, once");

  world.run = RUN(null);
  host.rerender();
  keepFinishedAway(card(sagaEvent(KEY)));
  assert.equal(counts.filed, 1, "no bout out: nothing more is taken in");
  delete globalThis.window;
});

test("the board holds while the pop-up plays this run's bout, and until that result is put away", () => {
  freshWorld();
  const world = { run: RUN() };
  const { host } = hostBoard(world);
  assert.equal(host.current, null, "nothing in the pop-up: the board's sheets open as usual");

  duel(sagaEvent(KEY), false);
  tell(LIVE_BOUT_EVENT); host.rerender();
  assert.equal(host.current, null, "this bout kept on the mat (not the pop-up's) does not hold the board");

  duel({ kind: "quick-duel", id: "q" }, true);
  tell(LIVE_BOUT_EVENT); host.rerender();
  assert.equal(host.current, null, "another mode's bout in the pop-up does not hold Story's board");

  duel(sagaEvent("parry-1:1343874861:4"), true);
  tell(LIVE_BOUT_EVENT); host.rerender();
  assert.equal(host.current, null, "a Story bout for another bout key does not hold this board");

  duel(sagaEvent(KEY), true);
  tell(LIVE_BOUT_EVENT); host.rerender();
  assert.equal(host.current, "playing", "the pop-up plays this bout: no bout sheet offers a second launch");

  world.run = RUN(null);
  host.rerender();
  assert.equal(host.current, null, "the run has no bout out: a reel save, even of its old key, holds nothing");
  world.run = RUN();
  host.rerender();

  local.removeItem(DUEL_SAVE_KEY);
  noteFinishedBout(noted(KEY));
  keepFinishedAway(card(sagaEvent(KEY)));
  world.run = RUN(null);
  host.rerender();
  assert.equal(host.current, "result", "the result card of this run's bout is up: the board's next sheet waits so it cannot shut the pop-up out");

  keepFinishedAway(card(sagaEvent("other-chapter:7:3")));
  host.rerender();
  assert.equal(host.current, null, "another run's result card does not hold this board");

  keepFinishedAway(card(sagaEvent(KEY)));
  host.rerender();
  clearFinishedAway();
  host.rerender();
  assert.equal(host.current, null, "Done put the result away: the board carries on");
  delete globalThis.window;
});

test("a reel save the pop-up cannot pick up loses its mark, so the board never sticks on Playing in the pop-up", () => {
  freshWorld();
  // The review's repro: a retired save marked as the pop-up's, for the very bout the run has out (the worst case).
  const raw = JSON.stringify({ format: 2, setup: { event: { kind: "saga", id: "parry-1:old:1" }, rulesVersion: "retired-old" }, decisions: [], reel: true });
  local.setItem(DUEL_SAVE_KEY, raw);
  assert.equal(EngineSession.restore(JSON.parse(raw)), null, "the pop-up cannot resume it (live-bout-dock.tsx pickUp)");
  const world = { run: { chapterId: "parry-1", seed: "old", actions: [{ type: "roll" }], bout: { key: "parry-1:old:1" } } };
  const { host } = hostBoard(world);
  assert.equal(host.current, "playing", "marked as the pop-up's: held until the pop-up says otherwise");

  assert.equal(dropReelMark(raw), true, "what pickUp does when the resume fails");
  host.rerender();
  assert.equal(host.current, null, "the mark is gone and the board was told: its sheets open again");
  assert.equal(JSON.parse(local.getItem(DUEL_SAVE_KEY)).reel, undefined, "the save itself is kept, as an ordinary kept match");
  assert.equal(dropReelMark(raw), false, "a save that changed since is never written over");
  delete globalThis.window;
});

test("a second tab holds too: another tab's records are asked again when they change", () => {
  freshWorld();
  const { host } = hostBoard({ run: RUN() });
  duel(sagaEvent(KEY), true); // tab A's pop-up took the bout; this tab hears only the storage event
  tell("storage"); host.rerender();
  assert.equal(host.current, "playing", "tab B no longer offers Fight it myself while tab A's pop-up plays the bout");
  local.removeItem(DUEL_SAVE_KEY);
  tell("storage"); host.rerender();
  assert.equal(host.current, null);
  delete globalThis.window;
});

test("a result put away in another tab frees this tab's board: Done there is heard here", () => {
  freshWorld();
  const world = { run: RUN(null) };
  const { host } = hostBoard(world);
  keepFinishedAway(card(sagaEvent(KEY))); // this tab heard the finish
  host.rerender();
  assert.equal(host.current, "result", "the result card of this run's bout holds the board");

  // Tab A presses Done: it clears the shared record, but its put-away event never leaves tab A.
  const elsewhere = globalThis.window;
  globalThis.window = new EventTarget();
  clearFinishedAway();
  globalThis.window = elsewhere;
  host.rerender();
  assert.equal(host.current, "result", "nothing heard yet");

  tell("storage"); host.rerender();
  assert.equal(host.current, null, "the storage change from tab A frees the board");

  keepFinishedAway(card(sagaEvent(KEY)));
  host.rerender();
  const quiet = globalThis.window;
  globalThis.window = new EventTarget();
  clearFinishedAway();
  globalThis.window = quiet;
  tell("visibilitychange"); host.rerender();
  assert.equal(host.current, null, "and so does coming back to this tab, if the storage event was missed");
  delete globalThis.window;
});

test("Story Mode's board wires the bout return and hands the hold to the chapter", () => {
  const home = readFileSync(new URL("../../app/story/story-home.tsx", import.meta.url), "utf8");
  assert.match(home, /const popUpHold = useBoardBoutReturn\(saga\.run \?\? null, \(\) => \{ void takeStored\(\{ quiet: true \}\); \}\);/);
  assert.match(home, /popUpHold=\{popUpHold \?\? \(watching \? "ringside" : null\)\}/, "the pop-up's hold, or Ringside's while its reel is open");
  const play = readFileSync(new URL("../../app/story/story-play.tsx", import.meta.url), "utf8");
  assert.match(play, /const sheetsOpen = !busy && !menu && !wheel && !popUpHold;/, "every board sheet (and Autopilot) waits while the pop-up holds the bout");
  const dock = readFileSync(new URL("../../app/mat/live-bout-dock.tsx", import.meta.url), "utf8");
  assert.match(dock, /if \(duel && bout\.resumeSaved\(duel\.saved, duel\.raw\)\) return;\n[^\n]*\n\s*dropReelMark\(duel\?\.raw \?\? readDuelSave\(\)\);/, "a reel save the pop-up cannot resume loses its mark");
});
