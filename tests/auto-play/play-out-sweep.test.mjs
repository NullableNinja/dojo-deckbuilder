// The slow tier's sweep: playOut (the one headless runner) makes the same decisions as Game.run on 200 Quick Duel
// seeds (docs/cleanup/autoplay.md §5). The fast tier runs a 20-seed sample in one-runtime.test.mjs.
import test from "node:test";
import { assertPlayOutMatchesRun } from "../helpers/play-out-vs-run.mjs";

test("playOut makes the same decisions as Game.run for the same judgement, on 200 Quick Duel seeds", () => {
  for (let seed = 1; seed <= 200; seed += 1) assertPlayOutMatchesRun(seed);
});
