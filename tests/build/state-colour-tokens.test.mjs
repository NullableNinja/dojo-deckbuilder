// State colours come from the tokens (W1-23, prioritised parts): one HP colour system (the --pf-health-* tiers on the
// phone, the table and the result), one disabled-button rule, the review meter in brass, no Tag Team green, and the scene
// reveal's "Leaving" line in the stage cream token. Every rule is read from the source, as the other CSS tests do.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

test("the table's HP bar uses the health tiers and no literal colours", () => {
  const css = read("app/mat/hp-bar.css");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  for (const tier of ["healthy", "warning", "critical"]) assert.match(css, new RegExp(`hp-tier-${tier}[^{]*em\\.hp-fill \\{ background: var\\(--pf-health-`));
  assert.doesNotMatch(css, /hp-(rushed|creased|shocked|soaked|bleeding|burning|poisoned|frozen)[^{]*em\.hp-fill \{ background/, "statuses keep their decoration layers, not their own fill");
  assert.match(css, /hp-guarded[^{]*\{ outline: 2px solid var\(--pf-guard\)/);
});

test("the result's HP bar takes its tier's health colour", () => {
  assert.match(read("app/result/match-result.css"), /\.mr-hp-bar\.hp-tier-critical i \{ background: var\(--pf-health-critical\)/);
  assert.match(read("app/result/match-result.tsx"), /className=\{`mr-hp-bar hp-tier-\$\{healthTier\(/);
});

test("one disabled-button rule, in tokens, and no local opacity copies", () => {
  const globals = read("app/ui/globals.css");
  assert.doesNotMatch(globals, /\.button:disabled/);
  assert.match(globals, /:is\(\.button, \.bout-fight\):is\(:disabled, \[aria-disabled="true"\]\) \{ color: var\(--pf-muted\); background: var\(--pf-surface-dim\); border: 1\.5px dashed var\(--pf-line-strong\);/);
  for (const file of ["app/forge/card-forge.css", "app/replay/incident-report.css", "app/learn/fundamentals.css"]) assert.doesNotMatch(read(file), /\.button:disabled/, file);
});

test("Tag Team is not green, and the green accent is gone", () => {
  assert.doesNotMatch(read("app/learn/reference-pages.tsx"), /"green"/);
  assert.doesNotMatch(read("app/ui/detail-modal.tsx"), /"green"/);
  assert.doesNotMatch(read("app/ui/globals.css"), /accent-green/);
});

test("the scene reveal's Leaving line and the review meter use tokens", () => {
  assert.doesNotMatch(read("app/mat/mat.css").match(/\.scene-reveal-previous \{[^}]*\}/)[0], /rgba\(/);
  assert.match(read("app/today/quarterly-review.css"), /::-webkit-progress-value \{ background: var\(--pf-brass\)/);
});
