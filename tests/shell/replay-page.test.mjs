// W1-24, the Replay page on tablet and desktop: its grid rows keep their own height, and the shared-replay field is a
// paper box at every width.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the Replay page's rows never stretch to the page height", () => {
  assert.match(read("app/replay/incident-report.css"), /\.replay-page \{ display: grid; grid-template-columns: minmax\(0, 1fr\); align-content: start;/);
});

test("the paste field is a paper box at every width, not only on phones", () => {
  const css = read("app/ui/paste-field.css");
  const base = css.slice(css.indexOf("@layer components"), css.indexOf("@layer responsive"));
  assert.match(base, /\.replay-paste \{[^}]*padding: 12px; border: 1px solid var\(--pf-line-strong\); border-radius: var\(--pf-radius\); background: var\(--pf-surface-raised\); \}/);
  assert.doesNotMatch(css.slice(css.indexOf("@layer responsive")), /\.replay-paste \{ border:/, "no phone-only copy left");
});
