// A big moment's offer ("… is nearly down: finish it yourself?", "… is in trouble: take over?") is said with the reel's
// round-end line, one announcement, so a watched bout keeps to its few lines (scripts/check/reel-watch.mjs: its rounds
// plus three) while every bout still says what it paid (scripts/check/sr-path.mjs, A11Y-D27). In Step, where the round
// line is silent and the caption reads each beat, the controls say the offer as it fires.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const dialog = readFileSync(new URL("../../app/mat/bout-reel-dialog.tsx", import.meta.url), "utf8");

test("while the reel plays, the offer joins the round-end line it comes with", () => {
  // From the beat's own HP, so the line is decided once a beat and never said again with the offer added.
  assert.match(dialog, /const beatHp = beats\[index\] && "hp" in beats\[index\] \? beats\[index\]\.hp : null;/);
  assert.match(dialog, /const spoken = useSpokenLine\(beats, index, fighters, cardName, resumedAt, inline, beatHp \? offerWords\(momentAt\(beatHp\), fighters\) : null\);/);
  assert.match(dialog, /if \(line !== null\) said\.current = offer \? `\$\{line\} \$\{offer\}` : line;/, "added only when the line is written, never as a line of its own");
});

test("the controls say the offer on their own only in Step", () => {
  assert.match(dialog, /<p className="sr-only" aria-live="polite">\{speeds && rate === 0 \? offer \|\| "" : ""\}<\/p>/);
  assert.equal(dialog.match(/is nearly down: finish it yourself\?/g)?.length, 1, "one source for the offer's words (offerWords)");
});
