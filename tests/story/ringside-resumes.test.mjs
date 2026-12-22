// A Story bout's Ringside reel cut off mid-bout (a reload, or a phone that closed the app) comes back at the beat it
// left, with its watch so far, not from the bell (bug hunt, owner path item 4). Before, Auto-continue relaunched the
// reel from its first beat, and a reel opened by hand was gone: the board offered the fight again.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { recordSpec } from "../../app/platform/save-manifest.ts";
import { forgetRingsidePosition, keepRingsidePosition, ringsidePosition } from "../../app/story/ringside-position.ts";
import { createSpeedLog } from "../../app/story/speed-log.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const KEY = "ch-1:7:12";

function withMemory(run) {
  const data = new Map();
  const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
  setSaveBackend("local", () => memory);
  try { run(data); } finally { resetSaveBackends(); }
}

test("the reel's place is kept for its bout only, and forgotten once that bout is filed", () => withMemory((data) => {
  assert.equal(ringsidePosition(KEY), null, "a new reel starts at the bell");
  const place = { key: KEY, beat: 14, speedRuns: [[1, 6], [4, 8]], watchedSeconds: 9.5 };
  keepRingsidePosition(place);
  assert.deepEqual(ringsidePosition(KEY), place);
  assert.equal(ringsidePosition("ch-1:7:13"), null, "another bout's reel does not open at this place");
  forgetRingsidePosition("ch-1:7:13");
  assert.deepEqual(ringsidePosition(KEY), place, "forgetting another bout leaves this one");
  forgetRingsidePosition(KEY);
  assert.equal(ringsidePosition(KEY), null);
  data.set("paper-fu:paper-fu-story-ringside-v1", "{not json");
  assert.equal(ringsidePosition(KEY), null, "an unreadable place is no place");
  data.set("paper-fu:paper-fu-story-ringside-v1", JSON.stringify({ key: KEY, beat: 3, speedRuns: [["fast", 2]] }));
  assert.equal(ringsidePosition(KEY), null, "a malformed speed log is no place");
}));

test("the record stays on this device: never synced or exported", () => {
  assert.equal(recordSpec("paper-fu-story-ringside-v1")?.policy, "device");
});

test("a resumed reel's speed log goes on from the log it had, so the credit isn't reset by a reload", () => {
  const log = createSpeedLog(1, [[4, 10]]);
  log.beat(10);
  log.beat(11);
  log.beat(12);
  assert.deepEqual(log.runs(), [[4, 10], [1, 2]], "the beats before the reload keep their speed; the reopened beat itself is not counted again");
  assert.deepEqual(createSpeedLog(2).runs(), [], "a new reel starts empty");
});

test("SagaWatch opens at the kept beat, keeps its place each beat and forgets it once the bout is filed or taken over", () => {
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /const \[resumed\] = useState\(\(\) => \(from \? null : ringsidePosition\(boutKey\)\)\);/, "a handed-back bout plays from the mat's save instead");
  assert.match(watch, /createSpeedLog\(speed, resumed\?\.speedRuns\)/);
  assert.match(watch, /useRef\(resumed\?\.watchedSeconds \?\? 0\)/);
  assert.match(watch, /initialBeat=\{resumed\?\.beat \?\? -1\}/);
  assert.match(watch, /if \(!from && index < last\) keepRingsidePosition\(\{ key: boutKey, beat: index, speedRuns: speeds\.runs\(\), watchedSeconds: watchedSeconds\.current \}\);/);
  assert.match(watch, /fileOnceAtEnd\(\(\) => \{\s*forgetRingsidePosition\(boutKey\);/, "filing forgets the place");
  assert.match(watch, /if \(save\) \{ forgetRingsidePosition\(boutKey\); onTakeOver\(save\); \}/, "a take-over hands the bout to the mat");
  assert.match(watch, /watchedSeconds\.current = \(resumed\?\.watchedSeconds \?\? 0\) \+ seconds;/, "the seconds watched before the reload still count");
});

test("the board reopens any reel Auto-continue does not take (one opened by hand, an elite, the boss); Auto-continue reopens its own", () => {
  const sheet = read("app/story/story-sheet.tsx");
  assert.match(sheet, /useEffect\(\(\) => \{ if \(reopenWatch\) onWatch\?\.\(\); \}, \[\]\);/);
  const play = read("app/story/story-play.tsx");
  assert.match(play, /sheetsOpen && decision\.kind === "bout" && !chain\.takesBout && <BoutSheet [\s\S]*?reopenWatch=\{Boolean\(ringsidePosition\(boutKey\(\{ chapterId, seed, actions: run\.actions \}\)\)\)\}/);
});
