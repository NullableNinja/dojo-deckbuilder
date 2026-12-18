// Accessible names and hit areas from the December 2026 accessibility lane (docs/qa/accessibility-2026-12.md):
// a visible label is part of the control's name (WCAG 2.5.3), and a glossary word is a 44 x 44px target however small
// its line (WCAG 2.5.8 and the house 44px rule) without growing the word.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Today's open-work chips are named by what they show (\"Daily Bout · Unfiled\"), the task's label is a description", () => {
  const page = read("app/today/today-page.tsx");
  const chip = /<ul className="today-next-tasks"[\s\S]*?<\/ul>/.exec(page)?.[0] ?? "";
  assert.ok(chip, "the chip list is there");
  assert.doesNotMatch(chip, /aria-label=\{task\.label\}/, "an aria-label would replace the visible words");
  assert.match(chip, /<button type="button" title=\{task\.label\}[\s\S]*?\}>\{taskSummary\[task\.id\] \?\? task\.label\}<\/button>/);
});

test("a glossary word's invisible pad is at least 44 x 44px, centred on the word", () => {
  const css = read("app/ui/term.css");
  const pad = /\.term-word::after \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(pad, /width: max\(100% \+ 8px, 44px\)/);
  assert.match(pad, /height: max\(100% \+ 28px, 44px\)/);
  assert.match(pad, /transform: translate\(-50%, -50%\)/);
  assert.match(css, /\.term-word \{ position: relative; display: inline;/, "the word itself stays inline: no visual growth");
});
