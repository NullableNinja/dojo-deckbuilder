// The W2-12 pay chips (deferred until #126): each bout button carries the Merit its way of playing pays, as a chip under
// it, read from the career's own forecast of content/packs.json earn rules (ladderPayPreview), never written in code.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("each bout button has its pay chip, describing it, from the forecast", async () => {
  const panel = read("app/ladder/ladder-stop-panel.tsx");
  assert.match(panel, /chips=\{payEstimate \? \{ auto: <PayChip id=\{autoPayId\} estimate=\{payEstimate\.auto\} \/>, hand: <PayChip id=\{handPayId\} estimate=\{payEstimate\.hand\} \/> \} : undefined\}/);
  assert.match(panel, /autoPayId=\{payEstimate \? autoPayId : undefined\} handPayId=\{payEstimate \? handPayId : undefined\}/, "each chip describes its button");
  assert.match(panel, /<span key=\{key\} className="field-bout-choice">\{button\}\{chip\}<\/span>/, "the chip sits under its button");
  const preview = read("app/ladder/ladder-objective-preview.tsx");
  assert.match(preview, /<span className="field-pay-chip" id=\{id\}>\{meritRange\(estimate\)\}<\/span>/);
  const chip = preview.slice(preview.indexOf("export function PayChip"), preview.indexOf("function PayLine"));
  assert.doesNotMatch(chip.replace(/\/\*[\s\S]*?\*\//g, ""), /\b\d+\b/, "no figure is written into the chip");
});

test("the chip's words: a range, or one figure when a loss and a win pay the same", async () => {
  const { meritRange } = await import("../../app/ladder/ladder-pay-preview.ts");
  assert.equal(meritRange({ loss: { merit: 18, clearance: 2 }, win: { merit: 45, clearance: 5 } }), "18–45 Merit");
  assert.equal(meritRange({ loss: { merit: 0, clearance: 0 }, win: { merit: 0, clearance: 0 } }), "0 Merit", "a full Timesheet pays Auto nothing");
});

test("the chips are quiet, token-only tags and never grow the 44px buttons' targets smaller", () => {
  const css = read("app/ladder/ladder.css");
  const block = css.slice(css.indexOf("/* W2-12 pay chips"));
  assert.match(block, /\.field-bout-choice > \.button \{ width: 100%; \}/);
  assert.doesNotMatch(block.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,6}\b|rgb\(|green/i);
  assert.match(css, /\.field-bout-controls \.button[^{]*\{ min-height: 44px; \}|\.field-bout-controls \.button, [^{]*\{ min-height: 44px; \}/);
});
