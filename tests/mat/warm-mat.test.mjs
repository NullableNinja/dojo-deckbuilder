// The desks that open the mat warm it while idle (app/mat/warm-mat.ts, decision B32), and the warm-up never brings the
// mat into a desk's own download: the play page, the mat and the engine session are fetched by dynamic import only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const HEAVY = ["../play/play-setup", "./match-table.tsx", "./engine-session.ts"];

test("the Daily Bout desk and the Job Board warm the mat", () => {
  for (const page of ["app/today/daily-desk.tsx", "app/today/job-board-page.tsx"]) {
    const source = read(page);
    assert.match(source, /import \{ useWarmMat(, WARM_ON_INTENT)? \} from "\.\.\/mat\/warm-mat";/, page);
    assert.match(source, /\n  useWarmMat\(\);\n/, `${page} calls useWarmMat in its page component`);
  }
});

test("the warm-up fetches the mat by dynamic import, idle, and names a failed fetch", () => {
  const source = read("app/mat/warm-mat.ts");
  for (const module of HEAVY) {
    assert.ok(source.includes(`import("${module}")`), `${module} is fetched by dynamic import`);
    assert.ok(!new RegExp(`^import [^\\n]*from "${module.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "m").test(source), `${module} is never a static import`);
  }
  assert.match(source, /requestIdleCallback/);
  assert.match(source, /softFailure\("warm-mat", error\)/);
});

test("no warm-up on a slow or metered link or offline, and no step starts under a scroll", () => {
  const source = read("app/mat/warm-mat.ts");
  assert.match(source, /import \{ mayPrefetch \} from "\.\.\/shell\/prefetch-network";/, "the shell's one rule for speculative fetches");
  assert.match(source, /if \(!mayPrefetch\(navigator\)\) return;/);
  assert.match(source, /const STILL_MS = 1_500;/);
  assert.match(source, /window\.addEventListener\("scroll", arm, \{ capture: true, passive: true \}\);/, "a scroll calls a pending step off and re-arms it");
  assert.match(source, /idle = window\.requestIdleCallback\(start\);/, "a real idle moment, never an idle timeout");
});

test("the rules data is built in its own still spell after the files, or on intent at the Fight button", () => {
  const source = read("app/mat/warm-mat.ts");
  assert.match(source, /export const WARM_ON_INTENT = \{ onPointerDown: warmRules, onFocus: warmRules, onMouseEnter: warmRules \}/);
  assert.match(source, /fetchMatFiles\(\)\.then\(\(\) => \{ if \(!left\) cancelRules = whenStill\(warmRules\); \}\)/);
  assert.match(read("app/today/daily-bout-ui.tsx"), /className="bout-fight" \{\.\.\.WARM_ON_INTENT\}/);
  assert.match(read("app/today/job-board-page.tsx"), /job-take \$\{[^}]+\}`\} \{\.\.\.WARM_ON_INTENT\}/);
  assert.match(read("app/today/job-board-page.tsx"), /job-start" \{\.\.\.WARM_ON_INTENT\}/);
});
