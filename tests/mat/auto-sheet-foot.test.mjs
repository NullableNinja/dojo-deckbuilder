// The Auto sheet on a phone (app/mat/auto-battle-ui.tsx): its paper scrolls, and its actions (Start Auto, Keep playing;
// Take over) stay pinned at the paper's foot, whole without scrolling (390x844 had Start Auto at the screen's edge).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the phone sheet's foot is sticky on the paper's own surface", () => {
  const css = readFileSync("app/mat/auto-battle.css", "utf8");
  assert.match(css, /\.auto-sheet--phone \.auto-sheet-paper \{ padding-bottom: 0; \}/);
  assert.match(css, /\.auto-sheet--phone \.auto-sheet-foot \{ position: sticky; bottom: 0;[^}]*background: var\(--pf-surface-raised\);/);
});
