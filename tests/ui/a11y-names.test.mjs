// Accessible names and hit areas from the December 2026 accessibility lane (docs/qa/accessibility-2026-12.md):
// a visible label is part of the control's name (WCAG 2.5.3), and a glossary word is a 44 x 44px target however small
// its line (WCAG 2.5.8 and the house 44px rule) without growing the word.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Today leads with the fight (W2-05): one \"N things open\" line, no chip list, the rule of the day under the tabs", () => {
  const page = read("app/today/today-page.tsx");
  assert.doesNotMatch(page, /today-next-tasks/, "the chip list is gone: the tabs below carry each task's dot and name");
  assert.match(page, /\$\{remaining\} thing\$\{remaining === 1 \? "" : "s"\} still open today\./);
  assert.ok(page.indexOf("<PageTabs id=\"today\"") < page.indexOf("{!screen && memo}"), "the fight's tabs come before the rule of the day");
  assert.ok(page.indexOf("<ContractOfTheDay now={now}") < page.indexOf("House rules today"), "on a phone screen it folds at the end of the fight's body (app feel #1)");
  assert.match(page, /<a className="today-memo-builder" href=\{serializeRoute\(\{ page: "duel" \}\)\}>Write your own house rules/);
  assert.match(read("app/today/today-page.css"), /\.today-memo-builder \{[^}]*min-block-size: 44px;/, "the builder link is a 44px target");
});

test("a term's ⓘ chip is a 24px ring with a 44 x 44px pad; a chip row's chips are 44px tall (A11Y-D24)", () => {
  const css = read("app/ui/term.css");
  assert.match(css, /\.term-info \{ position: relative; z-index: 1; display: inline-grid; place-items: center; width: 24px; height: 24px;/);
  assert.match(css, /\.term-info::after \{ content: ""; position: absolute; top: 50%; left: 50%; width: 44px; height: 44px; transform: translate\(-50%, -50%\); \}/, "44px, centred, whatever the ring's border");
  assert.match(css, /\.term-chip \{[^}]*min-height: 44px;/);
  assert.match(css, /\.term-info\[aria-expanded="true"\] \{ color: var\(--pf-on-action\); background: var\(--pf-action\);/, "the open glyph is on-action ink, never white on salmon");
});

test("a fighter's status tray, a one-row strip that scrolls on the desktop mat, can be reached and scrolled by keyboard", () => {
  const arena = read("app/mat/mat-arena.tsx");
  assert.match(arena, /<div className="fighter-status-tray" role="group" tabIndex=\{0\} aria-label=\{`\$\{fighter\.name\} current statuses`\}>/);
  assert.match(read("app/mat/mat.css"), /\.fighter-status-tray:focus-visible \{ outline: 3px solid var\(--pf-focus\); outline-offset: 2px; \}/);
});

test("the axe probe names the failing nodes of a serious or critical finding even without --all (CI logs)", () => {
  assert.match(read("scripts/probes/a11y-axe.mjs"), /for \(const violation of opts\.all \? violations : bad\)/);
});
