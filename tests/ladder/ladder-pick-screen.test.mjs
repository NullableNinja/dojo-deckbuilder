// The Corporate Ladder's fighter pick on a phone held upright is a screen (mobile app-feel #1): the heading heads it,
// the first-visit card, the notice, the roster and its finders scroll in the body, and Clock in is the action row, so
// it is on screen before a fighter is chosen too. Elsewhere it pins only once a fighter is chosen (ladder-8).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");

test("the pick is a screen on an upright phone, with Clock in as its action row", () => {
  const pick = read("app/ladder/ladder-fighter-pick.tsx");
  assert.match(pick, /<PfScreen head=\{screen \? heading : undefined\} action=\{screen \? clockInRow : undefined\}>\{pick\}<\/PfScreen>/, "one tree in both layouts");
  assert.doesNotMatch(pick, /if \(screen\) return/, "the roster never remounts when the window changes");
  assert.match(pick, /className=\{`field-clock-in\$\{chosen && !screen \? " pf-pinned-cta" : ""\}`\}/, "pinned elsewhere only once a fighter is chosen");
  assert.match(pick, /\{!screen && heading\}/, "the heading heads the screen, and keeps its place elsewhere");
  assert.match(read("app/ladder/ladder.css"), /\.field-pick\.is-screen h2 \{ margin: 0; \}/);
});

test("too short for a screen, the greyed Clock in stays in the page until a fighter is chosen (ladder-8)", () => {
  assert.match(read("app/ladder/ladder.css"), /\.field-pick\.is-screen \.pf-screen\[data-fit="flow"\] > \.pf-screen-action:has\(\.field-clock-in > button:disabled\) \{ position: static; \}/);
});

test("Top never floats over a screen's action row, fallback included, and the check tests the whole row", () => {
  assert.match(read("app/ui/pf-screen.css"), /body\[data-shows-pf-screen\] \.back-to-top \{ display: none; \}/);
  assert.match(read("app/shell/page-flags.ts"), /"pf-screen": "\.pf-screen\[data-screen\]",/, "the flag is up only while a screen is one, upright or on its side");
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /const points = \[\[box\.left \+ 2, box\.top \+ 2\], \[box\.right - 2, box\.top \+ 2\], \[box\.left \+ 2, box\.bottom - 2\], \[box\.right - 2, box\.bottom - 2\], \[box\.left \+ box\.width \/ 2, box\.top \+ box\.height \/ 2\]\];/);
  assert.match(check, /something covers the action row at \$\{fit\.covered\.join\(" "\)\}/);
});

test("the check exempts only a fallback row the page leaves unpinned", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /const waiting = flow && getComputedStyle\(action\)\.position !== "sticky";/);
  assert.match(check, /if \(fit\.waiting\) continue;/);
});
