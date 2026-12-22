// The Ladder chain's reel across a reload (lead, Dec 22): its place is kept beat by beat in the shared reel-position
// record (app/mat/reel-position.ts) in the Ladder's own scope, keyed by the run and stop of its bout. The reel comes back
// at that beat with the seconds already watched and its fastest speed carried on, so the level credit still counts only
// seconds seen; filing, taking over or stopping forgets it, and a place left for another bout is dropped.
import test from "node:test";
import assert from "node:assert/strict";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { keepReelPosition, reelPosition } from "../../app/mat/reel-position.ts";
import { reelWatch } from "../../app/ladder/ladder-reel-watch.ts";
import { chainReelKey, chainReelPlace, LADDER_REELS } from "../../app/ladder/ladder-reel-resume.ts";

/** A device's local storage in memory, for the length of `run`. */
function onDevice(run) {
  const data = new Map();
  const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
  setSaveBackend("local", () => memory);
  try { run(); } finally { resetSaveBackends(); }
}

const BOUT = chainReelKey({ id: "run-7", stop: 3 });
const LAST = 11;

test("a chain bout's reel is kept beat by beat (never its last), and comes back after a reload at that beat", () => onDevice(() => {
  assert.equal(BOUT, "run-7:3");
  const page = chainReelPlace();
  const watch = reelWatch(() => 0);
  page.start(BOUT, watch, false);
  assert.equal(page.initialBeat(), -1, "a first showing starts at the bell");
  watch.pace(2);
  for (let beat = 0; beat <= 4; beat += 1) { page.played(beat * 1.5, watch); page.beat(beat, LAST, watch); }
  assert.deepEqual(reelPosition(LADDER_REELS, BOUT), { key: BOUT, beat: 4, speedRuns: [[2, 5]], watchedSeconds: 6 });

  // The page reloads: a new page, the same bout played again from its seed.
  const again = chainReelPlace();
  const fresh = reelWatch(() => 0);
  again.start(BOUT, fresh, false);
  assert.equal(again.initialBeat(), 4, "back at its beat");
  assert.equal(fresh.speed(), 2, "its fastest speed carried on");
  assert.equal(fresh.seconds(), 6, "its seconds seen carried on");
  again.played(2.5, fresh);
  assert.equal(fresh.seconds(), 8.5, "level credit counts only seconds seen: 6 before, 2.5 after");
  again.beat(LAST, LAST, fresh);
  assert.equal(reelPosition(LADDER_REELS, BOUT)?.beat, 4, "the last beat is not kept: the filing forgets the place");
  again.forget();
  assert.equal(reelPosition(LADDER_REELS, BOUT), null);
  assert.equal(again.initialBeat(), -1);
}));

test("another bout's reel drops a place left behind, and Story's reels in their own scope are left alone", () => onDevice(() => {
  keepReelPosition(LADDER_REELS, { key: chainReelKey({ id: "run-7", stop: 2 }), beat: 6, speedRuns: [[1, 7]], watchedSeconds: 9 });
  const page = chainReelPlace();
  page.start(BOUT, reelWatch(() => 0), false);
  assert.equal(page.initialBeat(), -1, "a different stop's reel starts at the bell");
  assert.equal(reelPosition(LADDER_REELS, chainReelKey({ id: "run-7", stop: 2 })), null, "and the stale place is gone");

  keepReelPosition("story", { key: "bout-1", beat: 3, speedRuns: [[1, 4]], watchedSeconds: 5 });
  page.forget();
  assert.equal(reelPosition("story", "bout-1")?.beat, 3, "a Story reel's place is not the Ladder's to forget");
}));

test("a reel that comes back while the page is hidden files as not watched, as a reel hidden at its start always has", () => onDevice(() => {
  const page = chainReelPlace();
  const watch = reelWatch(() => 0);
  page.start(BOUT, watch, false);
  page.beat(2, LAST, watch);
  const again = chainReelPlace();
  const hiddenNow = reelWatch(() => 0);
  again.start(BOUT, hiddenNow, true);
  assert.equal(hiddenNow.watched(), false, "the page hidden as the reel comes back: it files as auto-continue, as before");
}));

test("a reel played hidden (or skipped) before the reload stays unwatched after it (Codex on #478)", () => onDevice(() => {
  const page = chainReelPlace();
  const watch = reelWatch(() => 0);
  page.start(BOUT, watch, false);
  page.beat(0, LAST, watch);
  assert.equal(reelPosition(LADDER_REELS, BOUT)?.missed, undefined, "watched so far: nothing marked");
  watch.pageHidden();
  page.played(4, watch);
  page.beat(3, LAST, watch);
  assert.equal(reelPosition(LADDER_REELS, BOUT)?.missed, true, "the beats played hidden are kept as missed");

  const again = chainReelPlace();
  const fresh = reelWatch(() => 0);
  again.start(BOUT, fresh, false);
  assert.equal(again.initialBeat(), 3);
  assert.equal(fresh.watched(), false, "reopened on a visible page, the bout still files as unwatched");
}));
