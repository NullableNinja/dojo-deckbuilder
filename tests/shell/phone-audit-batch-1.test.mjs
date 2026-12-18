// Phone audit, batch 1 (ChatGPT's Dojo-Layout-Audit.csv and the Bugs lane; docs/decisions/mobile-audit-batch-1.md).
// Source contracts for the fixes; sizes were measured in a browser and are in the PR.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Today's lone Night Shift link is a 44px target, not a 19px line of text", () => {
  assert.match(read("app/today/today-page.css"), /\.today-note a \{ display: inline-flex; align-items: center; min-height: 44px;/);
});

test("Learn's training preferences span the panel like the Practice list, and Change is never squeezed", () => {
  assert.match(read("app/learn/learn-page.css"), /\.learn-preferences > :is\(\.learn-links, \.play-collection-mode\) \{ justify-self: stretch; \}/);
  assert.match(read("app/play/collection-mode.css"), /\.play-collection-mode a \{ display: grid; flex: none;/);
});

test("the friendly's start button says Start duel, like Quick Duel's, and fits one line at 320px", () => {
  assert.match(read("app/play/pass-and-play-panel.tsx"), /className="bout-fight friend-start" onClick=\{startHotseat\}>Start duel <span aria-hidden="true">→<\/span>/);
});

test("a search box is never a pixel short of a 44px target", () => {
  assert.match(read("app/ui/globals.css"), /\.search-box \{ min-height: 44px;/);
});

test("on a phone the Field Manual's Terms fold by topic, the first open", () => {
  const page = read("app/learn/field-manual-page.tsx");
  assert.match(page, /<details key=\{group\.topic\} className="manual-topic is-fold" open=\{index === 0\}><summary>\{label\}<\/summary>\{entries\}<\/details>/);
  // Phones open Terms inside the Manual's accordion fold (W2-22), which passes fold; wide screens pass fold={false}.
  assert.match(page, /<TermsTab onOpen=\{onOpen\} fold=\{fold\} \/>/);
  assert.match(page, /\{entry\.id === tab && <FolderBody tab=\{entry\.id\} onOpen=\{onOpen\} fold \/>\}/);
  assert.match(read("app/learn/field-manual-page.css"), /\.manual-topic\.is-fold > summary \{ display: flex; align-items: center; gap: 8px; min-height: 48px;/);
});

test("Learn's link lists are one row of equal cells from tablet width, never 2 + 1", () => {
  assert.match(read("app/learn/learn-page.css"), /@media \(min-width: 700px\) \{ \.learn-links \{ grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\); \} \}/);
});
