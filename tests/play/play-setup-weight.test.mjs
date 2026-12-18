// Play's setup screen (app/play/play-setup.tsx) is a menu: it must not carry the mat. Its static imports are what the
// route preload fetches before the screen is usable, so the engine session, the rules runtime and the live bout load
// with the mat instead (lazily), after the screen is up (docs/perf/battle-baseline-2026-12.md, route bytes).
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";

const STATIC_IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\sfrom\s*)?["']([^"']+)["']/gm;
const resolveFrom = (from, specifier) => {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(dirname(from), specifier.replace(/\?.*$/, ""));
  return [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}.js`].find((path) => existsSync(path) && statSync(path).isFile()) ?? null;
};

/** Every module the file reaches through static, non-type imports. */
function staticClosure(entry) {
  const seen = new Set([resolve(entry)]);
  const queue = [...seen];
  while (queue.length) {
    const file = queue.shift();
    if (!/\.(?:ts|tsx|mjs|js)$/.test(file)) continue;
    for (const match of readFileSync(file, "utf8").matchAll(STATIC_IMPORT)) {
      const next = resolveFrom(file, match[1]);
      if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  return [...seen].map((path) => path.slice(process.cwd().length + 1));
}

test("Play's setup screen does not carry the engine, the rules runtime or the live bout", () => {
  const closure = staticClosure("app/play/play-setup.tsx");
  for (const heavy of ["app/mat/engine-session.ts", "content/editions/second-printing/runtime.json", "app/mat/live-bout.ts", "app/mat/auto-battle-controls.ts", "app/mat/match-table.tsx"]) {
    assert.equal(closure.includes(heavy), false, `${heavy} loads with the mat, not with the setup screen`);
  }
});

test("the setup screen warms the mat once it is idle, unless the player is offline or saving data", () => {
  const source = readFileSync("app/play/play-setup.tsx", "utf8");
  assert.match(source, /function warmTheMat\(\)/);
  assert.match(source, /saveData\) return;/);
  assert.match(source, /requestIdleCallback\(fetchMat/);
  assert.match(source, /^warmTheMat\(\);$/m);
});
