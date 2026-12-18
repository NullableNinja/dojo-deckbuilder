// The Collection's Unlocks tab names the next fighter or Boss the level track clears (app/collection/next-unlock.ts).
// Bug hunt, Dec 2026: at Level 30 the four Examiners reserved on the track have no card yet, so no level can clear
// them, and a Level 30 player was told "Next at Level 30" forever.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { nextUnlock, unlocksTabNote, unlocksStillWritten } from "../../app/collection/next-unlock.ts";

const fighter = (level, extra = {}) => ({ level, owned: false, ...extra });

test("the next unlock is the first one on the track not yet cleared", () => {
  const track = [fighter(2, { owned: true }), fighter(5), fighter(7)];
  assert.equal(nextUnlock(track), track[1]);
  assert.equal(unlocksTabNote(track), "Next at Level 5");
});

test("a fighter still being written is never next: no level clears it until its card ships", () => {
  const track = [fighter(29, { owned: true }), fighter(30, { comingSoon: true }), fighter(30, { comingSoon: true })];
  assert.equal(nextUnlock(track), undefined);
  assert.equal(unlocksStillWritten(track), 2);
  assert.equal(unlocksTabNote(track), "More coming soon");
});

test("a cleared track with nothing being written says so", () => {
  assert.equal(unlocksTabNote([fighter(3, { owned: true })]), "All cleared");
  assert.equal(unlocksTabNote([]), "All cleared");
});

test("the real level track: a Level 30 player who holds every printed unlock is not sent to Level 30", () => {
  const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
  const index = JSON.parse(readFileSync(new URL("../../app/data/card-index.json", import.meta.url), "utf8"));
  const printed = new Set([...index.fighters, ...index.secondPrinting.runtime].map((card) => card.catalogId));
  const track = packs.levelTrack.levels.flatMap((level) => level.rewards
    .filter((reward) => (reward.kind === "unlock-character" || reward.kind === "unlock-boss") && reward.catalogId)
    .map((reward) => {
      const comingSoon = Boolean(reward.comingSoon && !printed.has(reward.catalogId));
      return { level: level.level, comingSoon, owned: !comingSoon };
    }));
  assert.ok(track.some((entry) => entry.comingSoon), "the track still reserves fighters whose cards are being written");
  assert.notEqual(unlocksTabNote(track), `Next at Level ${Math.max(...track.map((entry) => entry.level))}`);
});
