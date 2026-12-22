// The Corporate Ladder's append-only seams (lane 17): the run-start registry (app/ladder/run-starts.ts) and the
// floor-staffing hook list (engine/ladder/floor-staffing.mjs). Later lanes add one line each; these tests pin the
// shape they add to and that an empty hook list changes nothing.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FLOOR_STAFFING_HOOKS, staffFloor } from "../../engine/ladder/floor-staffing.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("floor staffing: no hook answering keeps the dealt opponent", () => {
  assert.deepEqual(FLOOR_STAFFING_HOOKS.map((hook) => hook.name), ["formerEmployeeStaffing"], "one line per staffing kind (lane 29: Former Employees)");
  const context = { run: { id: "r", stop: 0, fighterId: "you" }, stop: { kind: "bout" }, opponentId: "dealt", rng: { next: () => 0.5 } };
  assert.deepEqual(staffFloor(context), { opponentId: "dealt" }, "a run with no staff keeps the dealt opponent");
  assert.deepEqual(staffFloor(context, []), { opponentId: "dealt" });
  assert.deepEqual(staffFloor(context, [() => null, () => ({})]), { opponentId: "dealt" }, "an answer without an opponent is no answer");
});

test("floor staffing: hooks are asked in order and the first answer wins", () => {
  const asked = [];
  const hooks = [
    (context) => { asked.push("a"); return context.stop.kind === "boss" ? { opponentId: "boss-staff" } : null; },
    () => { asked.push("b"); return { opponentId: "ghost", seat: { deck: ["x"] }, source: "former-employee" }; },
    () => { asked.push("c"); return { opponentId: "never" }; },
  ];
  assert.deepEqual(staffFloor({ run: {}, stop: { kind: "bout" }, opponentId: "dealt", rng: { next: () => 0 } }, hooks), { opponentId: "ghost", seat: { deck: ["x"] }, source: "former-employee" });
  assert.deepEqual(asked, ["a", "b"]);
});

test("run starts: one registry, one entry per line, and the page shows them through the run-start panel", () => {
  const registry = read("app/ladder/run-starts.ts");
  const list = registry.slice(registry.indexOf("export const RUN_STARTS"));
  const entries = list.split("\n").filter((line) => /^\s+\{ id: "/.test(line));
  // Later lanes append run starts (the Temp contract, Pay Grades); choosing a fighter stays first, and ids stay unique.
  const ids = entries.map((line) => line.match(/id: "([^"]+)"/)[1]);
  assert.equal(ids[0], "fighter");
  assert.equal(new Set(ids).size, ids.length);
  for (const line of entries) assert.match(line, /^\s+\{ id: "[a-z-]+", variant: "[a-z-]+", title: "[^"]+", requirement: "[^"]+", Panel: [A-Z]\w+ \},$/, "each run start and its chooser copy are on one line");
  assert.match(read("app/ladder/ladder-run-start.tsx"), /RUN_STARTS\.map\(/);
  assert.match(read("app/ladder/ladder-page.tsx"), /<RunStartPanel /);
});

test("the Ladder page is split by role, and the reel has its own slot in the run view", () => {
  const page = read("app/ladder/ladder-page.tsx");
  assert.ok(page.split("\n").length < 120, "the page shell stays small");
  for (const part of ["ladder-run-start", "ladder-run-view", "ladder-timesheet-panel"]) assert.match(page, new RegExp(`from "\\./${part}"`));
  const view = read("app/ladder/ladder-run-view.tsx");
  assert.match(view, /from "\.\/ladder-floor-map"/);
  assert.match(view, /from "\.\/ladder-reel-slot"/);
  assert.doesNotMatch(view, /BoutReelDialog/, "reels are drawn by the reel slot only");
});

test("the climb loads other tab panels and reports separately from its first controls", () => {
  const starts = read("app/ladder/run-starts.ts");
  for (const panel of ["run-start-grade", "hiring/temp-contract-panel"]) {
    assert.match(starts, new RegExp(`lazyWithRetry\\(\\(\\) => import\\("\\./${panel}"\\)`));
  }
  const page = read("app/ladder/ladder-page.tsx");
  assert.match(page, /from "\.\/hiring\/temp-contract-save"/);
  assert.doesNotMatch(page, /from "\.\/hiring\/temp-contract-store"/);
  const view = read("app/ladder/ladder-run-view.tsx");
  assert.match(view, /import \{ useReports \} from "\.\/ladder-reports-slot"/);
  assert.match(view, /import type \{ Report \} from "\.\/ladder-reports"/);
  assert.doesNotMatch(view, /^import \{[^}]*\} from "\.\/ladder-reports";/m, "the reports stay out of the run view's own chunk");
  assert.match(read("app/ladder/ladder-reports-slot.ts"), /loadReports = \(\) => import\("\.\/ladder-reports"\)/);
});
