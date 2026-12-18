// The arc's finale screen loads when an arc is won, not with the board (the Story board's 240 KB first-paint budget,
// scripts/check/check-bundle-budget.mjs). The screen itself is unchanged; only when it loads moved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("story-home loads the arc finale lazily, behind a Suspense line", () => {
  const home = readFileSync("app/story/story-home.tsx", "utf8");
  assert.match(home, /import type \{ ArcCompleteView \} from "\.\/story-arc-complete";/);
  assert.match(home, /const SagaArcComplete = lazyWithRetry\(\(\) => import\("\.\/story-arc-complete"\)/);
  assert.match(home, /<Suspense fallback=\{<p className="saga-note" role="status">Filing the arc…<\/p>\}><SagaArcComplete /);
});

