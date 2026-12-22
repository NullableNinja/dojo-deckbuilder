// Design study W2-15, the mat result's payoff: the step bar's "+N" tag reads what the filed payroll counted (never
// recomputed), a marker names the next reward, the tag's entrance has a still twin, and on a phone the Incident Report
// is one 44px chip so Payroll sits higher.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/result/match-result.tsx");
const css = read("app/result/match-result.css");
const levelLine = page.slice(page.indexOf("function LevelLine("), page.indexOf("/** A sheet over the result:"));

test("the +N tag is the filed payroll's level points, and the marker is the next unpaid milestone's reward", () => {
  assert.match(levelLine, /const gained = levelMeritOf\(pay\);/, "N comes from the payroll that was filed");
  assert.match(levelLine, /\+\{gained\.toLocaleString\(\)\}/);
  assert.match(levelLine, /progress\.quarters\.find\(\(mark\) => !mark\.claimed\)/, "the first milestone not yet paid");
  assert.match(levelLine, /milestone\.rewards\.map\(rewardLabel\)/, "its reward in the game's own words");
  assert.match(levelLine, /\{ at: 100, words: clearanceGoalLabel\(progress\) \}/, "else the next level, at the bar's end");
  assert.match(levelLine, /Merit toward your level from this match/, "the bar's name says the gain too");
});

test("the tag's entrance only plays with motion on; reduced motion shows it at once", () => {
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"), css.indexOf("@keyframes mr-thunk"));
  assert.match(motion, /:root:not\(\[data-motion="reduced"\]\) \.mr:not\(\.is-still\) \.mr-meter-gain-tag \{ animation: mr-tag/);
  assert.doesNotMatch(css.replace(motion, ""), /\.mr-meter-gain-tag \{[^}]*animation/, "no animation outside the guard");
});

test("on a phone the Incident Report is one 44px chip; tokens only", () => {
  const phone = css.slice(css.indexOf("W2-15: on a phone the Incident Report"));
  assert.match(phone, /@media \(max-width: 899px\)/);
  assert.match(phone, /\.mr-headline \.mr-folder\.mr-headline-takeaway \{[^}]*min-height: 44px;/);
  assert.match(phone, /\.mr-headline-takeaway \.mr-folder-body \{[^}]*white-space: nowrap;/);
  const bar = css.slice(css.indexOf("W2-15: the gain's"), css.indexOf(".mr-meter-next-label b"));
  assert.doesNotMatch((bar + phone).replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,6}\b|rgb\(|green/i);
});
