// W2-13 (docs/design/design-study-2026-12.md, REPLAY-2): the Replay page with nothing filed yet. Plain words (no
// "engine mat", no "PFR1"), one orange way to make the first replay (Play a Quick Duel), and the shared-replay box still
// on screen. No featured bout: the content has no canonical replay code to show, and none is invented.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../../app/replay/replay-page.tsx", import.meta.url), "utf8");
const archive = page.slice(page.indexOf("function Archive()"), page.indexOf("function RetiredReplay"));

test("an empty archive explains itself in plain words and offers a Quick Duel", () => {
  assert.doesNotMatch(archive, /engine mat/);
  assert.match(archive, /No replays yet\./);
  assert.match(archive, /className="button primary"[^>]*onClick=\{\(\) => navigate\(\{ page: "playtest" \}\)\}>Play a Quick Duel/);
});

test("the 'your last few matches' line shows only when there are matches", () => {
  assert.match(archive, /\{matches\.length > 0 && <p>/);
  assert.doesNotMatch(archive, /matches\.length \|\| "few"/);
});

test("Watch a shared replay stays on the page, without the PFR1 jargon", () => {
  assert.match(archive, /<label htmlFor="replay-paste-input">Watch a shared replay<\/label>/);
  assert.doesNotMatch(archive, /PFR1/);
  assert.match(archive, /placeholder="Replay link or code"/);
});
