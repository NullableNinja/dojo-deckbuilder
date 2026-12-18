// The mat re-renders on every tap. Work that reads the whole career (the worn title, a fighter's paid rank) is kept
// behind useMemo, so a tap does not walk the career again; it is redone only when the career or the outfit changes.
// Card pictures and the Auto sheet's gauges are memoised, so a tap that only picks a card re-renders no card face.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { samePlayState } from "../../app/mat/why-chip.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the mat works out the worn title only when the career or the outfit changes", () => {
  const table = read("app/mat/match-table.tsx");
  const hook = read("app/mat/worn-title.ts");
  assert.match(table, /useWornTitle\(\)/);
  assert.doesNotMatch(table, /titleName\(/, "the mat leaves the title to the memoised hook");
  assert.match(hook, /useMemo\(\(\) => titleName\([^)]*\)[^\n]*\[cosmetics, careerState\]\)/);
  assert.equal(hook.match(/titleName\(/g)?.length, 1, "titleName is called once, inside the memo");
});

test("a fighter's rank walks the paid upgrades only when the workshop, the career or the fighter changes", () => {
  const rank = read("app/forge/fighter-rank.ts");
  assert.match(rank, /useMemo\(\(\) => paidUpgrades\([^\n]*\[workshop, state, fighterId\]\)/);
  assert.equal(rank.match(/paidUpgrades\(/g)?.length, 1, "paidUpgrades is called once, inside the memo");
});

test("play states are compared by what they say, since the hand rebuilds them on every render", () => {
  assert.equal(samePlayState(undefined, undefined), true);
  assert.equal(samePlayState({ playable: true }, { playable: true }), true);
  assert.equal(samePlayState({ playable: false, why: { kind: "zone", incoming: "High" } }, { playable: false, why: { kind: "zone", incoming: "High" } }), true);
  assert.equal(samePlayState({ playable: false, why: { kind: "zone", incoming: "High" } }, { playable: false, why: { kind: "zone", incoming: "Low" } }), false);
  assert.equal(samePlayState({ playable: false, why: { kind: "timing", window: "Yell" } }, { playable: false, why: { kind: "timing", window: "Ascend" } }), false);
  assert.equal(samePlayState({ playable: false, why: { kind: "cost" } }, { playable: false, why: { kind: "used" } }), false);
  assert.equal(samePlayState({ playable: true }, { playable: false, why: { kind: "cost" } }), false);
  assert.equal(samePlayState(undefined, { playable: true }), false);
});

test("a card's picture and the Auto sheet's gauges are memoised, the picture comparing its play state by value", () => {
  assert.match(read("app/mat/mat-parts.tsx"), /export const CardPicture = memo\(function CardPicture[\s\S]*?\}, \(before, after\) => before\.card === after\.card[^\n]*samePlayState\(before\.state, after\.state\)\);/);
  assert.match(read("app/mat/auto-battle-ui.tsx"), /const StyleGauges = memo\(function StyleGauges/);
});
