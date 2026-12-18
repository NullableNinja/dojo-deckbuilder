// The mat re-renders on every tap. Work that reads the whole career (the worn title, a fighter's paid rank) is kept
// behind useMemo, so a tap does not walk the career again; it is redone only when the career or the outfit changes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the mat works out the worn title only when the career or the outfit changes", () => {
  const title = read("app/mat/worn-title.ts");
  assert.match(title, /useMemo\(\(\) => titleName\([^)]*\)[^\n]*\[cosmetics, careerState\]\)/);
  assert.doesNotMatch(title.replace(/useMemo\(\(\) => titleName/g, ""), /titleName\(/, "no titleName call outside the memo");
  const table = read("app/mat/match-table.tsx");
  assert.match(table, /const wornTitle = useWornTitle\(\);/, "the mat reads it through the memoised hook");
  assert.doesNotMatch(table, /titleName\(/, "and never works it out itself");
});

test("a fighter's rank walks the paid upgrades only when the workshop, the career or the fighter changes", () => {
  const rank = read("app/forge/fighter-rank.ts");
  assert.match(rank, /useMemo\(\(\) => paidUpgrades\([^\n]*\[workshop, state, fighterId\]\)/);
  assert.equal(rank.match(/paidUpgrades\(/g)?.length, 1, "paidUpgrades is called once, inside the memo");
});
