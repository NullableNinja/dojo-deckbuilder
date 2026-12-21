// The Kata phone mat's vertical budget (docs/decisions/mobile-kata-mat-budget.md): the goal is one row (title and
// stars as a toggle, then whole-label actions), so the arena is 65px at 360×800 instead of 21; the objective opens on a
// tap and is always in the panel's accessible name; the quiet commentary sits beside the "goes first" note.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the objective is always in the goal panel's accessible name, and opens under a toggle", () => {
  const mat = read("app/learn/kata-mat.tsx");
  assert.match(mat, /aria-label=\{`Kata Problem \$\{problem\.number\}: \$\{problem\.title\}\. \$\{objective\}`\}/);
  assert.match(mat, /className="kata-goal-toggle" aria-expanded=\{goalOpen\} onClick=\{\(\) => setGoalOpen\(\(open\) => !open\)\}/);
});

test("on the phone mat the goal is one row with whole labels at 12px, and the objective waits for the toggle", () => {
  const css = read("app/learn/kata.css");
  assert.match(css, /\.phone-mat \.kata-goal-objective \{ display: none; \}/);
  assert.match(css, /\.phone-mat \.kata-goal\.is-open \.kata-goal-objective \{ display: block;/);
  assert.match(css, /\.phone-mat \.kata-goal-actions button \{ padding: 0 8px; white-space: nowrap; font-size: 12px; \}/);
  assert.doesNotMatch(css, /max-width: 60px/, "no squeezed buttons");
});

test("the quiet commentary never sits under the goes-first note on the Kata mat: it is a chip on the floor (M1)", () => {
  assert.doesNotMatch(read("app/learn/kata.css"), /pm-clash\.is-quiet/, "no Kata override");
  assert.match(read("app/mat/phone-mat.css"), /\.phone-mat \.pm-clash\.is-quiet \{ top: auto; bottom: 6px;/);
});
