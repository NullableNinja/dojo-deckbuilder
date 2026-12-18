// The match result carries app/collection/first-pack.tsx with the mat. Opening the pack files it at once (eager), but
// the ceremony and the collection shelf (every card's face and name) load only once a pack is open or on offer, so the
// mat never downloads the whole card list for a pack it may never offer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const staticImports = (source) => [...source.matchAll(/^import [^;]*? from "([^"]+)";/gm)].map((match) => match[1]);

test("the first pack and the pack opening carry neither the ceremony nor the collection shelf", () => {
  for (const path of ["app/collection/first-pack.tsx", "app/collection/career-pack-opening.tsx"]) {
    const imports = staticImports(read(path));
    assert.ok(!imports.includes("./collection-shelf"), `${path} imports the collection shelf statically`);
    assert.ok(!imports.includes("./career-pack-ceremony"), `${path} imports the ceremony statically`);
  }
  assert.match(read("app/collection/first-pack.tsx"), /lazyWithRetry\(\(\) => import\("\.\/career-pack-ceremony"\)\)/);
});

test("the pack is filed by the eager opening, before any lazy module loads", () => {
  const opening = read("app/collection/career-pack-opening.tsx");
  assert.match(opening, /careerStore\.openBooster\(seriesId, options\)/, "usePackOpening files the pack itself");
  assert.ok(staticImports(read("app/collection/first-pack.tsx")).includes("./career-pack-opening"), "first-pack opens through the eager module");
});
