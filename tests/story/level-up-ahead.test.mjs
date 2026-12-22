// The level-up's boss odds measured from the Ringside reel (lead, Dec 22): a watched bout's result is known when its
// reel opens, so the engine files it on a copy of the run and, when a level-up follows, deals the boss setups that
// level-up will ask for. The live run is never changed (state, seed and draws byte-identical), and the setups are the
// very ones the level-up sheet measures once the bout is filed.
import assert from "node:assert/strict";
import test from "node:test";
import { boutSetup, createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { oddsKey } from "../../engine/story/odds.mjs";
import { decisionOf, levelUpPreviews } from "../../app/story/story-view.ts";
import { levelUpAhead } from "../../app/story/level-up-ahead.ts";
import { measuredArcs, storyEnv } from "../../scripts/measure/story-credit-measure.mjs";

const keysOf = (setups) => setups.filter(Boolean).map(oddsKey);

test("from the reel's result: the level-up's own boss setups, on a copy of the run, and nothing when none follows", () => {
  const env = storyEnv();
  let bouts = 0;
  let levelUps = 0;
  for (const arcId of measuredArcs()) for (const chapterId of env.pkg.arcs.get(arcId).chapters) {
    let run = createChapterRun(env, { arcId, chapterId, seed: 5 });
    for (let guard = 0; guard < 3000 && run.status === "active"; guard += 1) {
      let action = autoAction(env, run);
      if (boutSetup(env, run) && action.type === "boutResult") {
        action = { ...action, how: "watched" };
        const before = JSON.stringify(run);
        const ahead = levelUpAhead(env, run, action);
        assert.equal(JSON.stringify(run), before, "the live run (its state, seed and draws) is never changed");
        const filed = step(env, run, action).state;
        const decision = decisionOf(env, filed);
        bouts += 1;
        if (decision.kind === "levelUp") {
          levelUps += 1;
          const { before: boss, after } = levelUpPreviews(env, filed, decision.options);
          assert.deepEqual(keysOf(ahead), keysOf([boss, ...after]), "the setups the level-up sheet measures");
        } else assert.deepEqual(ahead, [], "no level-up, nothing measured");
        run = filed;
        continue;
      }
      run = step(env, run, action).state;
    }
  }
  assert.ok(bouts > 10, `${bouts} bouts`);
  assert.ok(levelUps > 0, `${levelUps} level-ups followed a bout`);
});
