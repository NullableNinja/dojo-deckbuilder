// A won chapter's confetti falls behind the receipt's words, not over them (bug hunt, Dec 2026): the player is reading
// the payoff while it falls, and the still pieces of reduced motion lay over the receipt's first line. The receipt owns
// the rule: its paper is a stacking context (the torn-edge clip-path), so a confetti layer at z-index -1 paints above
// the paper and under its text.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/story/story.css", import.meta.url), "utf8");
const receipt = readFileSync(new URL("../../app/story/story-receipt.tsx", import.meta.url), "utf8");

test("the receipt's confetti sits under its text, inside the paper", () => {
  assert.match(css, /\.saga-receipt-paper > \.fx-confetti \{ z-index: -1; \}/, "behind the words");
  assert.match(css, /\.saga-receipt-paper \{[^}]*clip-path: polygon\(/, "the paper is a stacking context, so -1 stays above its background");
  assert.match(receipt, /<div className="saga-receipt-paper">\s*\{receipt\.won && <Suspense fallback=\{null\}><ChapterConfetti /, "the confetti is the paper's own child");
});

test("the receipt's title keeps clear of the Won/Lost stamp, which a one-line title ran under on a wide receipt", () => {
  assert.match(css, /\.saga-receipt \{ --saga-receipt-stamp-room: 84px;/, "the stamp's width plus its offset from the paper's padding");
  assert.match(css, /\.saga-receipt h1 \{[^}]*padding-inline-end: var\(--saga-receipt-stamp-room\);/);
  assert.match(css, /\.saga-receipt-stamp \{ position: absolute; top: 18px; right: 16px; [^}]*width: 82px; height: 82px;/, "the stamp the room is sized for");
});
