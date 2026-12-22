// The Ladder's one-tap auto-battle hook (app/ladder/ladder-auto-battle.ts), wired end to end: which Timesheet source a
// watched reel files under, and what moves it to ladder-auto (Skip, the page hidden while it plays or when it starts),
// and the speed it was watched at (lead review of PR #106, M1).
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { fakeTimers, hostHook } from "../helpers/hook-host.mjs";
import { currentStop, isFight, newRun, STOPS, writeFieldTest } from "../../app/ladder/ladder-run.ts";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";

const { useAutoBattle } = await import("../../app/ladder/ladder-auto-battle.ts");
const { careerStore } = await import("../../app/career/career.ts");

const FIGHTER = "DDB-CHR-CORE-001";
/** A fresh run standing in front of its first ordinary bout (not a grudge match, which files no pay). */
function atABout() {
  const fresh = newRun(FIGHTER, 77, "2026-12-11T08:00:00Z");
  const stop = STOPS.findIndex((_, index) => { const kind = currentStop({ ...fresh, stop: index })?.kind; return isFight(kind) && kind !== "rival"; });
  return { ...fresh, stop };
}

/** The hook on a bout, watching, with the career's door recording what it was asked to file. */
function hosted({ hiddenAtStart = false } = {}) {
  const timers = fakeTimers();
  const listeners = new Set();
  const page = { visibilityState: hiddenAtStart ? "hidden" : "visible", addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn), activeElement: null, body: null };
  globalThis.window = timers;
  globalThis.document = page;
  const filed = [];
  careerStore.get = () => ({ status: "career", state: { profileId: "wiring" } });
  careerStore.fileResult = (receipt, source, options = {}) => { filed.push({ source, speed: options.speed ?? 1 }); return { merit: 1, eligible: true }; };
  // The run is saved, as the Ladder page saves it, so the hook knows it is the current one.
  const data = new Map();
  setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }));
  const world = { run: atABout(), filed, page, timers };
  writeFieldTest(world.run);
  const after = { filed() {}, handBack() {}, on: false, toggle() {}, run: () => world.run };
  world.host = hostHook(() => useAutoBattle({ run: world.run, watch: true, after, save: (next) => { if (next) world.run = next; }, setReport() {} }));
  world.hook = () => world.host.current;
  /** Press Auto-battle: the bout plays after its 60 ms "Battling" paint, and its reel opens. */
  world.battle = () => { world.hook().auto(); timers.fire(); world.host.rerender(); assert.ok(world.hook().reel, "the reel is open"); };
  world.hide = () => { page.visibilityState = "hidden"; listeners.forEach((fn) => fn()); };
  world.close = () => { world.hook().reelClosed(); world.host.rerender(); };
  return world;
}

test.afterEach(() => resetSaveBackends());

test("a reel watched to its end files as ladder-watched at 1x", () => {
  const world = hosted();
  world.battle();
  world.close();
  assert.deepEqual(world.filed, [{ source: "ladder-watched", speed: 1 }]);
  assert.equal(world.run.bouts.at(-1).watched, true, "the run records the bout as watched, for its commendation");
});

test("a reel sped to 2x files ladder-watched at 2x", () => {
  const world = hosted();
  world.battle();
  world.hook().reelPace(2);
  world.close();
  assert.deepEqual(world.filed, [{ source: "ladder-watched", speed: 2 }]);
});

test("Skip (or Escape, which skips) files the bout as ladder-auto", () => {
  const world = hosted();
  world.battle();
  world.hook().reelSkip();
  world.close();
  assert.deepEqual(world.filed, [{ source: "ladder-auto", speed: 1 }]);
  assert.equal(world.run.bouts.at(-1).watched, undefined);
});

test("the page hidden while the reel plays files it as ladder-auto", () => {
  const world = hosted();
  world.battle();
  world.hide();
  world.close();
  assert.deepEqual(world.filed, [{ source: "ladder-auto", speed: 1 }]);
});

test("a page already hidden when the reel starts files it as ladder-auto", () => {
  const world = hosted({ hiddenAtStart: true });
  world.battle();
  world.close();
  assert.deepEqual(world.filed, [{ source: "ladder-auto", speed: 1 }]);
});

test("hidden only after the last beat played: still watched", () => {
  const world = hosted();
  world.battle();
  world.hook().reelBeat(world.hook().reel.beats.length - 1);
  world.hide();
  world.close();
  assert.deepEqual(world.filed, [{ source: "ladder-watched", speed: 1 }]);
});

test("the Ladder's reel passes Skip, its speed and its beats on to the dialog, whose Escape skips", async () => {
  const { readFile } = await import("node:fs/promises");
  const slot = await readFile(new URL("../../app/ladder/ladder-reel-slot.tsx", import.meta.url), "utf8");
  // Its beats reach the host through the Finish it pause (app/ladder/ladder-finish-it.tsx), which hands them on as they were.
  // The Ladder reel shows the Ringside speeds and remembers the choice; a change still reaches onPace (W1-10).
  assert.match(slot, /export function BoutReel\([^]*?useFinishPrompt\(reel, \{ finish: onTakeOver, onBeat, inChain: false \}\)[^]*?<BoutReelDialog [^>]*onSkip=\{onSkip\} speed=\{readLadderReelSpeed\(\)\} onSpeed=\{\(speed: LadderReelSpeed\) => \{ writeLadderReelSpeed\(speed\); onPace\(speed\); \}\} onWatched=\{onWatched\} onBeat=\{prompt\.onBeat\}/, "its seconds on screen too (the Ladder's level credit by time watched)");
  const view = await readFile(new URL("../../app/ladder/ladder-run-view.tsx", import.meta.url), "utf8");
  assert.match(view, /<BoutReel [^>]*onClose=\{reelClosed\} onSkip=\{reelSkip\} onPace=\{reelPace\} onWatched=\{reelPlayed\} onBeat=\{reelBeat\}/);
  const dialog = await readFile(new URL("../../app/mat/bout-reel-dialog.tsx", import.meta.url), "utf8");
  assert.match(dialog, /const skip = \(\) => \{ if \(index < last\) onSkip\?\.\(/, "Skip reports to onSkip");
  assert.match(dialog, /const onEscape = \(\) => \{ if \(onDismiss\) onDismiss\(\); else if \(onBreak\) return false; else if \(finished\) onClose\(\); else skip\(\); return true; \};/, "Escape before the finish skips");
  assert.match(dialog, /onCancel: \(event[^=]*=> \{ event\.preventDefault\(\); onEscape\(\); \}/, "the pop-up's Escape goes through onEscape");
  assert.match(dialog, /toggleFast=\{\(\) => \{ setFast\(!fast\); onSpeed\?\.\(fast \? 1 : 2\); \}\}/, "the 2x toggle reports its speed");
});
