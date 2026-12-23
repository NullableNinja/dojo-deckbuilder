// The wiring of the tier-up odds measured from the reel (SOC-9, lead review of #484): the reel tells its result to the
// board (onOutcome), and taking the bout over cancels what was measured ahead from it. Pinned in the source so a
// refactor can't drop the cancel or the hook without failing here.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the reel hands its result to the board, and Take over cancels the measures made from it", () => {
  const home = read("app/story/story-home.tsx");
  const reel = home.slice(home.indexOf("<SagaWatch "), home.indexOf("/>", home.indexOf("<SagaWatch ")));
  assert.ok(reel.includes("onOutcome={watching.foresee}"), "the watched bout's result reaches the board's foresee");
  const takeOver = home.slice(home.indexOf("const takeOver = "), home.indexOf("const toChapters = "));
  assert.match(takeOver, /beforeOpen: \(\) => \{[^}]*dropAhead\(\);[^}]*setWatching\(null\);/s, "taking over drops the reel's measures before the mat opens");
  const play = read("app/story/story-play.tsx");
  assert.ok(play.includes('onWatch={() => onBout(decision.bout, "watched", (result) => fileAuto(result, "watched"), { foresee, carryOn: prefs.autoFight })}'), "Watch passes the board's foresee");
  assert.match(play, /const foresee = \(result: BoutResult\) => \{ measureAhead\(tierUpAhead\(env, run\.state, autoResultAction\(run\.state, result, "watched"\)\), sagaTable\(\)\); \};/, "foresee files on a copy and measures ahead (never shown)");
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /useEffect\(\(\) => \{ foresee\?\.\(watched\.outcome\); \}, \[watched, foresee\]\);/, "the reel tells its result once, when it opens");
});
