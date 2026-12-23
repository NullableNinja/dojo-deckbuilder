// A bout watched in Ringside is filed when its reel reaches the end, not when "See the report" is pressed (bug hunt,
// owner path, Dec 2026). Before, locking the phone, switching apps or reloading on the WON screen lost the win: no
// Merit, no XP, and the board offered the same fight again. The rule is app/story/watch-filing.ts; story-watch.tsx
// and story-home.tsx wire it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileOnceAtEnd } from "../../app/story/watch-filing.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the reel's last beat files the bout once; closing afterwards files nothing more", () => {
  const filed = [];
  const filing = fileOnceAtEnd(() => filed.push("filed"));
  filing.beat(0, 9);
  filing.beat(8, 9);
  assert.deepEqual(filed, [], "nothing before the last beat");
  filing.beat(9, 9);
  assert.deepEqual(filed, ["filed"], "the last beat files it");
  filing.beat(9, 9);
  filing.close();
  assert.deepEqual(filed, ["filed"], "once only");
});

test("a reel closed before its end (Escape skips, then closes) still files once", () => {
  const filed = [];
  const filing = fileOnceAtEnd(() => filed.push("filed"));
  filing.beat(3, 9);
  filing.close();
  filing.close();
  assert.deepEqual(filed, ["filed"]);
});

test("closing gives what the filing paid, whether the last beat or the close itself filed it", () => {
  const payroll = { merit: 40 };
  const atEnd = fileOnceAtEnd(() => payroll);
  atEnd.beat(9, 9);
  assert.equal(atEnd.close(), payroll, "filed at the last beat");
  let calls = 0;
  const early = fileOnceAtEnd(() => { calls += 1; return payroll; });
  assert.equal(early.close(), payroll, "filed on the close");
  assert.equal(early.close(), payroll);
  assert.equal(calls, 1, "still once");
});

test("See the report opens the bout's payroll (the mat's slip), then goes back to the board", () => {
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /if \(!onward && !carryOn && paid\) setReport\(paid\);\s*else onClose\(\);/, "a watched bout's pay opens the report; Auto's reel, and Carry on, go straight on");
  assert.match(watch, /if \(report\) return <Suspense fallback=\{.*?\}><RingsideReport payroll=\{report\} onClose=\{onClose\} \/><\/Suspense>;/, "the report replaces the reel, and closing it closes Ringside");
  assert.match(watch, /const RingsideReport = lazyWithRetry\(\(\) => import\("\.\/ringside-report"\)\);/, "loaded on demand, so the slip's styles stay out of the reel's bundle");
  assert.match(watch, /if \(index >= last && !onward\) void RingsideReport\.preload\(\);/, "fetched at the last beat, so the report opens at once");
  const report = read("app/story/ringside-report.tsx");
  assert.match(report, /<FileSheet open [^>]*doneLabel="Back to the board"[^>]*onClose=\{onClose\}>\s*<PayrollReceipt payroll=\{payroll\}/, "the report is the payroll slip");
  const play = read("app/story/story-play.tsx");
  assert.match(play, /const payroll = payStoryAuto\(result\.receipt\);[\s\S]*?return \{ payroll, seal \};/, "filing a watched bout hands back its payroll (and its seal step, for the payoff beat)");
  const home = read("app/story/story-home.tsx");
  assert.match(home, /file: \(result\) => \{ clearMatSave\(from\.raw\); return file\(result\); \}/, "a handed-back bout's payroll comes through too");
});

test("Ringside files through the rule at the last beat, and the report button only closes the reel", () => {
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /fileOnceAtEnd\(/, "SagaWatch uses the rule");
  assert.match(watch, /const onBeat = useCallback\(\(index: number\) => \{\s*speeds\.beat\(index\);[\s\S]*?const done = filing\.beat\(index, last\);\s*if \(done\) setFiled\(done\);\s*\}/, "every beat goes through it, so the last one files");
  assert.match(watch, /const paid = filing\.close\(\)\?\.payroll;/, "closing files only if the end did not");
  const home = read("app/story/story-home.tsx");
  assert.match(home, /<SagaWatch [^>]*onFile=\{\(result\) => watching\.file\(\{ \.\.\.result, how: "watched" \}\)\}/, "the result is filed while the reel still shows it");
  assert.match(home, /onClose=\{\(\) => setWatching\(null\)\}/, "See the report closes the reel");
  assert.doesNotMatch(home, /setWatching\(null\); file\(/, "filing no longer waits for the close");
  assert.match(home, /popUpHold=\{popUpHold \?\? \(watching \? "ringside" : null\)\}/, "the board's sheets (a level-up) wait until the reel closes, so the win is not covered");
});

test("the reel says what every bout paid, and when it paid nothing, why in the payroll's own words", async () => {
  // Every bout says it (sr-path: winner, then pay, then the next fight); a quick K.O. under the minimum rounds says why.
  const { filedWords } = await import("../../app/story/story-pay.ts");
  assert.equal(filedWords({ merit: 68, reason: null, lines: [] }), "68 Merit filed.");
  assert.equal(filedWords({ merit: 0, reason: "too-short", lines: [] }), "Quick K.O.: no Merit filed.");
  assert.equal(filedWords({ merit: 0, reason: null, lines: [{ id: "story-replay", merit: 0 }] }), "Replay allowance used: no Merit filed.");
  assert.match(read("app/story/story-watch.tsx"), /aria-live="polite">\{filed\?\.payroll \? filedWords\(filed\.payroll\) : ""\}/);
});
