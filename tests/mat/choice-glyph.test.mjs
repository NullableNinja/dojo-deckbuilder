// W2-16 (docs/design/design-study-2026-12.md, MAT-16): a choice sheet option as a glyph tile. The glyph ("+1 Focus")
// is read from the option's own label by pattern, never from a card or fighter; the result line says what is left of the
// label and, for a seat stat (Focus, HP), what it becomes.
import assert from "node:assert/strict";
import test from "node:test";
import { optionGlyph } from "../../app/mat/choice-glyph.ts";

const seat = { focus: 3, hp: 20, maxHp: 25 };

test("gains read as a plus glyph with the stat's new value", () => {
  assert.deepEqual(optionGlyph("Gain 1 Focus", seat), { glyph: "+1 Focus", tone: "gain", result: "Focus 3 → 4" });
  assert.deepEqual(optionGlyph("Skip this Kata's effect: gain 2 Focus", seat), { glyph: "+2 Focus", tone: "gain", result: "Skip this Kata's effect · Focus 3 → 5" });
});

test("a signed amount after a colon is the glyph; the words before it are the result line", () => {
  assert.deepEqual(optionGlyph("Spend your Tempo: +2 Guard", seat), { glyph: "+2 Guard", tone: "gain", result: "Spend your Tempo" });
  assert.deepEqual(optionGlyph("Set it aside: +1 Barrier", seat), { glyph: "+1 Barrier", tone: "gain", result: "Set it aside" });
  assert.deepEqual(optionGlyph("Next Attack +1", seat), { glyph: "+1", tone: "gain", result: "Next Attack" });
  assert.deepEqual(optionGlyph("Sign it: play on at ×2", seat), { glyph: "×2", tone: "gain", result: "Sign it: play on at" });
});

test("costs read as a minus glyph, and never go below zero in the projection", () => {
  assert.deepEqual(optionGlyph("Pay 2 Focus", seat), { glyph: "−2 Focus", tone: "cost", result: "Focus 3 → 1" });
  assert.deepEqual(optionGlyph("Pay 3 HP", seat), { glyph: "−3 HP", tone: "cost", result: "HP 20 → 17" });
  assert.deepEqual(optionGlyph("Pay 5 Focus", seat).result, "Focus 3 → 0");
  assert.deepEqual(optionGlyph("Pay 2 Receipts", seat), { glyph: "−2 Receipts", tone: "cost", result: null });
});

test("a gain of HP is capped at full HP; an option with no amount has no glyph", () => {
  assert.equal(optionGlyph("Gain 9 HP", seat).result, "HP 20 → 25");
  assert.equal(optionGlyph("Copy a card", seat), null);
  assert.equal(optionGlyph("Learn Iron Palm, forget Low Sweep", seat), null);
  assert.equal(optionGlyph("Gain 1 Focus", null).result, null, "no seat, no projection");
});

test("the choice sheet draws glyph tiles with clear names, and has no Back (the engine allows no cancel)", async () => {
  const { readFileSync } = await import("node:fs");
  const dialog = readFileSync(new URL("../../app/mat/mat-choice-dialog.tsx", import.meta.url), "utf8");
  assert.match(dialog, /optionGlyph\(option\.label, game\.players\[HUMAN\] \?\? null\)/, "read from the label and the human seat only");
  assert.match(dialog, /className=\{`is-glyph tone-\$\{glyph\.tone\}`\}/);
  assert.match(dialog, /aria-label=\{`\$\{option\.label\}\./, "the button's name is the full option, then what it does");
  assert.match(dialog, /aria-keyshortcuts=\{String\(key\(option\)\)\}/);
  assert.doesNotMatch(dialog, />Back</);
  assert.doesNotMatch(dialog, /onClose|onCancel/);
});
