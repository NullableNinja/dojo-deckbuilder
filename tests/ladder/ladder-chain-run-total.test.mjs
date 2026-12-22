// The run's Merit in Auto-continue's bar (Ladder owner-path pass, #8): "+N Merit this run", the orders' bouts' pay so
// far, where the eye is while the chain plays. The header's chip steps aside while the bar carries it, and comes back
// on the short and landscape phones whose bar has no room for the line.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const noComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "");

test("the bar shows the run's total from the orders' log, the one tally the Run Report uses", () => {
  const split = read("app/ladder/ladder-chain-split.tsx");
  assert.match(split, /<p className="chain-split__total"><b>\+\{chainTally\(run\)\.merit\.toLocaleString\("en-US"\)\} Merit<\/b> this run<\/p>/);
  assert.match(split, /<CampaignControlStatus className="chain-split__tape"[^\n]*\/>\n\s*<RunTotal run=\{run\} \/>/, "in the bar, after the tape line");
});

test("one total on screen at a time, and the phone's pane gives up the line, not the page's fit", () => {
  const css = noComments(read("app/ladder/ladder-chain-split.css"));
  assert.match(css, /^\.is-chain-split \.field-run-status__tally \{ display: none; \}/m, "the header chip steps aside");
  const tight = [...css.matchAll(/@media \((?:max-width: 440px\) and \(max-height: 660px\) and \(orientation: portrait|max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape)\) \{([\s\S]*?)\n\}/g)];
  assert.equal(tight.length, 2, "the short portrait and the landscape phone blocks");
  for (const [, block] of tight) {
    assert.match(block, /\.is-chain-split \.chain-split__total \{ display: none; \}/);
    assert.match(block, /\.is-chain-split \.field-run-status__tally \{ display: revert; \}/);
  }
  assert.match(tight[1][1], /\.is-chain-split \.chain-split__tape \{ grid-column: 1 \/ -1; \}/, "landscape: the tape keeps its whole row, so the three controls share the next one (861-1099px shows the tape)");
  assert.match(css, /--chain-pane-h: clamp\(274px, calc\(100dvh - 532px\), 460px\)/, "22px from the pane, floor included: 274 + 532 = 296 + 510");
  const total = css.match(/\.chain-split__total \{([^}]*)\}/)[1] + css.match(/\.chain-split__total b \{([^}]*)\}/)[1];
  assert.match(total, /var\(--pf-brass-text\)/);
  assert.doesNotMatch(total, /#[0-9a-f]{3,6}\b|rgb\(|green/i, "tokens only, no green");
});
