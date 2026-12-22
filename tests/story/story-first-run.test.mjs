// The first Story hour on a phone (first-run pass, Dec 2026): the probe found the case result's next step below the
// fold ("Try again", the arc's next step), the board strip's case title cut to "The Last Clean Cass…" by the loan stamp,
// and locked covers' arc names clipped. These hold the fixes in place.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the case result's next step is docked above the bar on phones, and the paper scrolls clear of it", () => {
  assert.match(read("app/story/story-receipt.tsx"), /<div className="saga-sheet-actions is-docked">\s*<button type="button" className="saga-primary" onClick=\{onNext\}>/);
  assert.match(read("app/story/story.css"), /@media \(max-width: 1099px\) \{ \.saga-page\.is-board \.saga-screen\.is-receipt \{ padding-bottom: calc\(env\(safe-area-inset-bottom\) \+ 72px \+ 132px\); \} \}/);
});

test("a phone's board strip gives the case title the room: the loan stamp stays for screen readers only", () => {
  const css = read("app/story/story.css");
  assert.match(css, /@media \(max-width: 599px\) \{\s*\.saga-strip \.saga-loan \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
  // Named in its text, not an aria-label (a plain span drops one, A11Y-D21): "Story loan: <fighter>".
  assert.match(read("app/story/story-strip.tsx"), /<span className="saga-loan">Story loan<span className="sr-only">: \{loan\}<\/span><\/span>/, "the loan is still named");
});

test("a locked cover shows its whole arc name in up to three lines", () => {
  assert.match(read("app/story/story.css"), /\.saga-cover\.is-locked b \{[^}]*-webkit-line-clamp: 3; line-clamp: 3;/);
});

test("a docked bar's quiet buttons take the on-ink colour (the result's \"Back to the chapters\" was ink on ink in light)", () => {
  const css = read("app/story/story.css");
  assert.match(css, /\.saga-sheet-actions\.is-docked :is\(\.saga-return, \.saga-ghost\) \{ color: var\(--saga-on-ink\); \}/);
  assert.match(css, /\.saga-sheet-actions \.saga-ghost \{ color: var\(--pf-ink\); \}/, "paper sheets keep ink buttons");
});

test("RT-P5: the arc complete's next step is docked too, \"Meet …\" full width over Forge and the Saga", () => {
  assert.match(read("app/story/story-arc-complete.tsx"), /<div className="saga-sheet-actions is-docked">/);
  const css = read("app/story/story.css");
  assert.match(css, /\.saga-arc-complete \.saga-sheet-actions\.is-docked \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.saga-arc-complete \.saga-sheet-actions\.is-docked \.saga-primary \{ grid-column: 1 \/ -1; \}/);
});
