// The run end as one screen (owner-path pass #3): the stamp, four figures, the Merit the run filed and two buttons
// lead; the rest waits under "Run details"; the reports' chunk is fetched while the run plays.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const noComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("the headline comes first, in order, and everything else is under Run details", () => {
  const reports = noComments(read("app/ladder/ladder-reports.tsx"));
  const report = reports.slice(reports.indexOf("export function RunReport"));
  const at = (pattern) => { const index = report.search(pattern); assert.ok(index >= 0, `has ${pattern}`); return index; };
  const order = [/<RunBadge id="hired-stamp" \/>/, /<dl className="field-end-stats">/, /<p className="field-end-merit"><b>\+\{merit\.toLocaleString\("en-US"\)\}<\/b> Merit filed this run<\/p>/, /<div className="field-actions">/, /<details className="field-run-details">/];
  const places = order.map(at);
  assert.deepEqual([...places].sort((a, b) => a - b), places, "stamp, stats, Merit, buttons, then the details");
  const actions = report.slice(at(/<div className="field-actions">/), at(/<details/));
  assert.equal((actions.match(/<button /g) ?? []).length, 2, "two buttons");
  assert.doesNotMatch(actions, /ModeButton|Personnel/, "Personnel Files is not one of them");
  const details = report.slice(at(/<details/));
  for (const part of [/<summary>Run details<\/summary>/, /endingFor\(run\)/, /<RunLines run=\{run\} \/>/, /<OrdersTally run=\{run\} \/>/, /<PayrollReceipt /, /<ReferencesNote /, /Personnel Files<\/ModeButton>/]) assert.match(details, part);
  assert.match(report, /const merit = career\.status === "career" \? runMeritFiled\(run, career\.state\?\.receipts\) : null;/, "the career's receipts, or nothing for a guest");
});

test("the details are a 44px disclosure, the figure is brass, tokens only", () => {
  const css = noComments(read("app/ladder/ladder.css"));
  assert.match(css, /\.field-run-details > summary \{[^}]*min-height: 44px;/);
  assert.match(css, /\.field-run-details > summary:focus-visible \{ outline: 3px solid var\(--pf-focus\);/);
  assert.match(css, /\.field-end-merit b \{[^}]*color: var\(--pf-brass-text\);/);
  for (const rule of css.match(/\.field-(?:end-merit|run-details)[^{]*\{[^}]*\}/g)) assert.doesNotMatch(rule, /#[0-9a-f]{3,6}\b|rgb\(|green/i);
  assert.doesNotMatch(css, /\.field-actions > \.mode-locked/, "no locked mode left in the bar to place");
});

test("the headline fits the first screen: no map on a finished run, figures two by two, one row of buttons in landscape", () => {
  const css = noComments(read("app/ladder/ladder.css"));
  assert.match(css, /^\.field-page--ended \.ladder-map \{ display: none; \}/m, "every screen, the desktop's included");
  assert.match(css, /\.field-page--ended \.field-end-stats \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); gap: 8px; \}/);
  assert.match(css, /\.field-page--ended \.field-end > \.field-actions \{ position: sticky;[^}]*grid-template-columns: minmax\(0, 1fr\);/, "two buttons, one a row");
  const landscape = css.slice(css.lastIndexOf("@media (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {"));
  assert.match(landscape, /--pf-pinned-dock-height: 64px;/);
  assert.match(landscape, /\.field-page--ended \.field-end > \.field-actions \{ bottom: var\(--pf-pinned-bottom\); grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\); \}/);
  assert.match(landscape, /\.field-page--ended \.field-end \.ladder-badge \{ float: left;/);
});

test("the reports are fetched while the run plays, then rendered from the loaded module (no fallback once in)", () => {
  const slot = noComments(read("app/ladder/ladder-reports-slot.ts"));
  assert.match(slot, /window\.setTimeout\(\(\) => \{ loadReports\(\)\.catch\(\(error\) => softFailure\("ladder reports prefetch", error\)\); \}, 800\);/);
  assert.match(slot, /return module \?\? LAZY;/, "the loaded module's own components, the lazy ones only before");
  const view = noComments(read("app/ladder/ladder-run-view.tsx"));
  assert.match(view, /export function RunView\([^]*?\{\n\s+const \{ FiledBoutReport, RunReport \} = useReports\(\);/);
  assert.doesNotMatch(view, /lazyWithRetry\(/, "no second, lazy copy in the run view");
});
