// The arc's finale screen loads when an arc is won, not with the board (the Story board's 240 KB first-paint budget,
// scripts/check/check-bundle-budget.mjs), together with the act page it follows when it closed an act (RT-P3).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("story-home loads the arc finale lazily, behind a Suspense line", () => {
  const home = readFileSync("app/story/story-home.tsx", "utf8");
  assert.match(home, /import type \{ ArcCompleteView \} from "\.\/story-arc-complete";/);
  assert.match(home, /const SagaFinale = lazyWithRetry\(\(\) => import\("\.\/story-finale"\)/, "the finale (act page, then arc complete) is one lazy chunk");
  assert.match(home, /<Suspense fallback=\{<p className="saga-note" role="status">Filing the arc…<\/p>\}><SagaFinale key=\{celebrating\.arcId\} /);
  assert.doesNotMatch(home, /^import (?!type )[^\n]*from "\.\/story-(arc-complete|act-filed|finale)"/m, "nothing but the view's type is imported eagerly");
});

