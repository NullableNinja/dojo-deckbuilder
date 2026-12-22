// One tap after a bout the player watched on Auto-continue (lead, Dec 22): the finished reel's main action is "Carry on"
// (back to the board, where the chain goes on), and "See the report" is a secondary link beside it. Off Auto-continue the
// reel ends on "See the report" as before; Auto's own reels (onward) already close themselves on "Carry on".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the board asks for one tap after a watched bout only while Auto-continue is on", () => {
  const play = read("app/story/story-play.tsx");
  assert.match(play, /export type BoutExtra = \{ failed\?: \(\) => void; foresee\?: \(result: BoutResult\) => void; carryOn\?: boolean \};/);
  assert.match(play, /onWatch=\{\(\) => onBout\(decision\.bout, "watched", \(result\) => fileAuto\(result, "watched"\), \{ foresee, carryOn: prefs\.autoFight \}\)\}/);
  const home = read("app/story/story-home.tsx");
  assert.match(home, /setWatching\(\{ bout, key, file, foresee, onward: how === "onward", carryOn \}\)/);
  assert.match(home, /<SagaWatch [^>]*carryOn=\{watching\.carryOn\}/);
});

test("the watched reel ends on Carry on with the report one link away; without it, on the report as before", () => {
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /\{\.\.\.\(carryOn && !onward \? \{ finishLabel: "Carry on", aside: \{ label: "See the report", onPress: openReport \} \} : \{\}\)\}/);
  assert.match(watch, /const close = \(\) => \{\s*const paid = filing\.close\(\)\?\.payroll;\s*if \(!onward && !carryOn && paid\) setReport\(paid\);\s*else onClose\(\);/);
  const reel = read("app/mat/bout-reel-dialog.tsx");
  assert.match(reel, /\{finished && !onBreak && aside && <button type="button" className="button ghost bout-reel__aside" onClick=\{aside\.onPress\}>\{aside\.label\}<\/button>\}/);
});
