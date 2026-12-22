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
  const order = [/<RunBadge id="hired-stamp" \/>/, /<h2>/, /<p className="field-end-merit"><b>\+\{merit\.toLocaleString\("en-US"\)\}<\/b> Merit filed this run<\/p>/, /<dl className="field-end-stats">/, /<div className="field-actions">/, /<details className="field-run-details" onToggle=\{showDetails\}>/];
  const places = order.map(at);
  assert.deepEqual([...places].sort((a, b) => a - b), places, "stamp, heading, Merit, figures, buttons, then the details: the Merit line is always on the first screen");
  const actions = report.slice(at(/<div className="field-actions">/), at(/<details/));
  assert.equal((actions.match(/<button /g) ?? []).length, 2, "two buttons");
  assert.doesNotMatch(actions, /ModeButton|Personnel/, "Personnel Files is not one of them");
  const details = report.slice(at(/<details/));
  for (const part of [/<summary>Run details<\/summary>/, /<LadderObjectiveAwards run=\{run\} \/>/, /<summary>Show the map<\/summary>\n\s*\{mapOpen && <FloorMap run=\{run\} compact=\{compact\} \/>\}/, /endingFor\(run\)/, /<RunLines run=\{run\} \/>/, /<OrdersTally run=\{run\} \/>/, /<PayrollReceipt /, /<ReferencesNote /, /Personnel Files<\/ModeButton>/]) assert.match(details, part);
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

test("on phones the figures are two by two and the two buttons one a row", () => {
  const css = noComments(read("app/ladder/ladder.css"));
  assert.match(css, /\.field-page--ended \.field-end-stats \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); gap: 8px; \}/);
  assert.match(css, /\.field-page--ended \.field-end > \.field-actions \{ position: sticky;[^}]*grid-template-columns: minmax\(0, 1fr\);/, "two buttons, one a row");
  const landscape = css.slice(css.lastIndexOf("@media (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {"));
  assert.match(landscape, /\.field-page--ended \.field-end > \.field-actions \{ bottom: var\(--pf-pinned-bottom\); grid-area: 3 \/ 3; grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\);/, "side by side in landscape");
});

test("the reports are fetched while the run plays, then rendered from the loaded module (no fallback once in)", () => {
  const slot = noComments(read("app/ladder/ladder-reports-slot.ts"));
  assert.match(slot, /window\.setTimeout\(\(\) => \{ loadReports\(\)\.catch\(\(error\) => softFailure\("ladder reports prefetch", error\)\); \}, 800\);/);
  assert.match(slot, /return module \?\? LAZY;/, "the loaded module's own components, the lazy ones only before");
  const view = noComments(read("app/ladder/ladder-run-view.tsx"));
  assert.match(view, /export function RunView\([^]*?\{\n\s+const \{ FiledBoutReport, RunReport \} = useReports\(\);/);
  assert.doesNotMatch(view, /lazyWithRetry\(/, "no second, lazy copy in the run view");
});

test("opening Run details brings them into view, at once under reduced motion; the awards and the map live there", () => {
  const reports = noComments(read("app/ladder/ladder-reports.tsx"));
  assert.match(reports, /if \(event\.target === event\.currentTarget && event\.currentTarget\.open\) event\.currentTarget\.scrollIntoView\(\{ block: "start", behavior: cardMotionDisabled\(\) \? "auto" : "smooth" \}\);/);
  const view = noComments(read("app/ladder/ladder-run-view.tsx"));
  assert.match(view, /run\.status === "active" && <LadderObjectiveAwards run=\{run\} \/>/, "no awards above the stamp of a finished run");
  const css = noComments(read("app/ladder/ladder.css"));
  assert.match(css, /^\.field-page--ended \.field-board > \.ladder-map \{ display: none; \}/m, "only the board's own map steps aside");
  assert.match(css, /\.field-run-map > summary \{[^}]*min-height: 44px;/);
});

test("under 600px tall the buttons follow the figures; a landscape phone shows the headline in two columns", () => {
  const css = noComments(read("app/ladder/ladder.css"));
  const short = css.slice(css.indexOf("@media (max-height: 599px) {"));
  assert.match(short, /\.field-page--ended \.field-end > \.field-actions \{ position: static;/);
  assert.match(short, /--pf-pinned-dock-height: 0px;/);
  const landscape = css.slice(css.lastIndexOf("@media (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {"));
  assert.match(landscape, /\.field-page--ended \.field-end \{ display: grid; grid-template-columns: auto minmax\(0, 1fr\) minmax\(0, 1\.25fr\);/);
  assert.match(landscape, /\.field-page--ended \.field-end > :is\(\.ladder-badge, \.field-stamp\) \{ grid-area: 1 \/ 1;/, "FAILED sits where HIRED does");
  assert.match(landscape, /\.field-page--ended \.field-end > :is\(\.field-end-merit, \.field-pay-note\) \{ grid-area: 2 \/ 1 \/ 3 \/ 3;/);
  assert.match(landscape, /\.field-page--ended \.field-end-stats \{ grid-area: 1 \/ 3 \/ 3 \/ 4;/);
});

test("no report text under the 12px floor: the orders' pay and the wallet's stubs line", () => {
  assert.match(read("app/ladder/ladder-orders.css"), /\.orders-log__pay \{[^}]*font-size: max\(var\(--pf-text-floor\), 1em\);/);
  assert.match(read("app/career/career-payroll.css"), /\.payroll-wallet small \{ font: 700 (?:12px|var\(--pf-text-floor\))\/1 var\(--pf-mono\);/);
});
