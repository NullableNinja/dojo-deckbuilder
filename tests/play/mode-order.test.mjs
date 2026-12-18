// The game modes' one order (decision 173): every mode list starts with Quick Duel, then Tag Team, Free-for-All and Boss
// Blitz, and no mode is singled out as "Recommended". Play setup lists its formats in GAME_MODES order
// (app/play/play-setup.tsx). app/cards/canonical-presentation.ts imports generated JSON the way only the bundler can,
// so the order is read from its source.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../../app/cards/canonical-presentation.ts", import.meta.url), "utf8");

test("Play's modes come in decision 173's order, Quick Duel first", () => {
  assert.match(source, /const MODE_ORDER = \["quick-duel", "tag-team", "standard-clash", "boss-blitz"\];/);
  assert.match(source, /\.sort\(\(a, b\) => MODE_ORDER\.indexOf\(a\.id\) - MODE_ORDER\.indexOf\(b\.id\)\)/);
});

test("no mode is labelled Recommended", () => {
  assert.doesNotMatch(source, /"Recommended"/);
});
