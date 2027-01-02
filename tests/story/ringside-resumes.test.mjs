// A Story bout's Ringside reel cut off mid-bout (a reload, or a phone that closed the app) comes back at the beat it
// left, with its watch so far, not from the bell (bug hunt, owner path item 4). Before, Auto-continue relaunched the
// reel from its first beat, and a reel opened by hand was gone: the board offered the fight again. The place is kept in
// the shared reel position (app/mat/reel-position.ts), this device's bookkeeping only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { isExported, isSynced, recordSpec } from "../../app/platform/save-manifest.ts";
import { keptThisVisit } from "../../app/platform/unreadable-saves.ts";
import { REEL_POSITION_KEY, forgetReelPosition, forgetStaleReelPosition, keepReelPosition, reelPosition } from "../../app/mat/reel-position.ts";
import { createSpeedLog } from "../../app/story/speed-log.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const KEY = "ch-1:7:12";

function withMemory(run) {
  const data = new Map();
  const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
  setSaveBackend("local", () => memory);
  try { run(data); } finally { resetSaveBackends(); }
}

test("the reel's place is kept for its reel only, and forgotten once that reel is filed", () => withMemory(() => {
  assert.equal(reelPosition("story", KEY), null, "a new reel starts at the bell");
  const place = { key: KEY, beat: 14, speedRuns: [[1, 6], [4, 8]], watchedSeconds: 9.5 };
  keepReelPosition("story", place);
  assert.deepEqual(reelPosition("story", KEY), place);
  assert.equal(reelPosition("story", "ch-1:7:13"), null, "another bout's reel does not open at this place");
  assert.equal(reelPosition("ladder", KEY), null, "nor another mode's reel with the same key");
  forgetReelPosition("story", "ch-1:7:13");
  forgetReelPosition("ladder", KEY);
  assert.deepEqual(reelPosition("story", KEY), place, "forgetting another reel leaves this one");
  forgetReelPosition("story", KEY);
  assert.equal(reelPosition("story", KEY), null);
}));

test("a place left behind (Brief, Quick-file, a hand fight, a lost or parked run) is forgotten when the board reads another bout", () => withMemory(() => {
  const place = { key: KEY, beat: 3, speedRuns: [[1, 4]], watchedSeconds: 3 };
  keepReelPosition("story", place);
  forgetStaleReelPosition("story", KEY);
  assert.deepEqual(reelPosition("story", KEY), place, "the board on that same bout keeps it");
  forgetStaleReelPosition("ladder", null);
  assert.deepEqual(reelPosition("story", KEY), place, "another mode never clears Story's");
  forgetStaleReelPosition("story", "ch-1:7:20");
  assert.equal(reelPosition("story", KEY), null, "another bout on the board drops it");
  keepReelPosition("story", place);
  forgetStaleReelPosition("story", null);
  assert.equal(reelPosition("story", KEY), null, "no bout on the board (a scene, the receipt) drops it");
}));

test("the record is this device's bookkeeping: never exported or synced, and an unreadable copy is dropped quietly", () => withMemory((data) => {
  assert.equal(recordSpec("paper-fu-reel-position-v1")?.policy, "internal");
  assert.ok(!recordSpec("paper-fu-reel-position-v1")?.player, "it does not follow the account slot");
  assert.equal(isExported("paper-fu-reel-position-v1"), false, "no save file, transfer code, QR code or #save link carries it");
  assert.equal(isSynced("paper-fu-reel-position-v1"), false, "the cloud never carries it");
  const before = keptThisVisit().length;
  data.set(REEL_POSITION_KEY, "{not json");
  assert.equal(reelPosition("story", KEY), null, "an unreadable place is no place");
  keepReelPosition("story", { key: KEY, beat: 2, speedRuns: [], watchedSeconds: 0 });
  assert.equal(reelPosition("story", KEY)?.beat, 2, "and is written over");
  assert.ok(![...data.keys()].some((key) => key.includes("unreadable")), "nothing kept aside");
  assert.equal(keptThisVisit().length, before, "and nothing announced");
  data.set(REEL_POSITION_KEY, JSON.stringify({ key: `story:${KEY}`, beat: 3, speedRuns: [["fast", 2]] }));
  assert.equal(reelPosition("story", KEY), null, "a malformed speed log is no place");
}));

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
  assert.match(watch, /const \[resumed\] = useState\(\(\) => \(from \? null : reelPosition\(STORY_REELS, boutKey\)\)\);/, "a handed-back bout plays from the mat's save instead");
  assert.match(watch, /createSpeedLog\(speed, resumed\?\.speedRuns\)/);
  assert.match(watch, /useRef\(resumed\?\.watchedSeconds \?\? 0\)/);
  assert.match(watch, /initialBeat=\{resumed\?\.beat \?\? -1\}/);
  assert.match(watch, /if \(!from && index < last\) keepReelPosition\(STORY_REELS, \{ key: boutKey, beat: index, speedRuns: speeds\.runs\(\), watchedSeconds: watchedSeconds\.current \}\);/);
  assert.match(watch, /fileOnceAtEnd\(\(\) => \{\s*forgetReelPosition\(STORY_REELS, boutKey\);/, "filing forgets the place");
  assert.match(watch, /if \(save\) \{ forgetReelPosition\(STORY_REELS, boutKey\); onTakeOver\(save\); \}/, "a take-over hands the bout to the mat");
  assert.match(watch, /watchedSeconds\.current = \(resumed\?\.watchedSeconds \?\? 0\) \+ seconds;/, "the seconds watched before the reload still count");
});

test("the board reopens any reel Auto-continue does not take (by hand, an elite, the boss, a launch that failed); Auto-continue reopens its own", () => {
  const sheet = read("app/story/story-sheet.tsx");
  assert.match(sheet, /useEffect\(\(\) => \{ if \(reopenWatch\) onWatch\?\.\(\); \}, \[\]\);/);
  const play = read("app/story/story-play.tsx");
  assert.match(play, /sheetsOpen && decision\.kind === "bout" && !chain\.takesBout && <BoutSheet [\s\S]*?reopenWatch=\{Boolean\(reelKey && reelPosition\(STORY_REELS, reelKey\)\)\}/, "the sheet is up exactly when the chain does not take the bout");
  assert.doesNotMatch(play, /reopenWatch=\{!prefs\.autoFight/, "never gated on the Auto preference: Auto-continue takes routine bouts only");
  assert.match(play, /const reelKey = useStoryReelKept\(decision\.kind === "bout" \? boutKey\(\{ chapterId, seed, actions: run\.actions \}\) : null\);/, "the board forgets any other bout's place");
  // What the chain takes: routine bouts only, and not the bout whose launch failed (failedAt === step), so that bout's
  // sheet (and its reopen) is up.
  assert.match(read("app/story/story-auto-continue.tsx"), /const takes = on && decision\.kind === "bout" && fightsOnAuto\(decision\.bout, preset\) && !onMat && failedAt !== step;/);
});
