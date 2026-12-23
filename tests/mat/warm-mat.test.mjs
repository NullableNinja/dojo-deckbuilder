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
    assert.match(source, /import \{ useWarmMat \} from "\.\.\/mat\/warm-mat";/, page);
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
  assert.match(source, /EngineSession\.secondPrintingData\(\)/);
});
