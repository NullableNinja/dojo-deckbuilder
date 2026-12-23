// The owner-path pay audit's rules (lead, Dec 22; docs/decisions/economy-owner-path-audit.md), pinned on today's rules
// through the real Story engine and payroll (scripts/measure/owner-path-audit.mjs, seeded):
// 1. Story: every bout on Auto watched at 1x pays exactly what the same bout pays by hand (Merit, level progress,
//    Tickets), and a chapter's Gold Stars do not depend on how its bouts were played; at 2x only level progress differs.
// 2. Story is bounded by its content: one docket play-through and the most the replay rule can ever pay are computed
//    from the chapters and pinned, so content growth that moves them is seen.
// 3. The Ladder: an hour, or a half hour, of the auto-continue chain watched at 1x levels within -5%..0% of the
//    Ladder by hand.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { ladderSession, storySession } from "../../scripts/measure/owner-path-audit.mjs";
import { sessionYield } from "../../scripts/measure/auto-pacing-measure.mjs";
import { storyCreditCeiling, storyEnv } from "../../scripts/measure/story-credit-measure.mjs";

test("Story on Auto at 1x pays every bout exactly as by hand: Merit, level progress, Tickets; Gold Stars by chapter", () => {
  const auto = storySession(economy, "auto1");
  const hand = storySession(economy, "hand");
  assert.ok(auto.bouts > 5, `a half hour on Auto plays ${auto.bouts} bouts`);
  assert.equal(auto.payGap, 0, "Merit and Tickets: the same as the same bout by hand");
  assert.equal(auto.levelGap, 0, "level progress: the same as the same bout by hand");
  assert.equal(auto.level, auto.merit, "watched at 1x, all of it counts toward the level");
  assert.ok(auto.tickets > 0, "Tickets are paid on Auto");
  assert.ok(auto.chaptersWon > 0 && hand.chaptersWon >= 0);
  if (hand.chaptersWon) assert.equal(auto.stars / auto.chaptersWon, hand.stars / hand.chaptersWon, "a chapter's Gold Stars whatever the way");
});

test("Story on Auto at 2x pays the same Merit and Tickets as by hand; only level progress counts by the time watched", () => {
  const twice = storySession(economy, "auto2");
  assert.equal(twice.payGap, 0);
  assert.ok(twice.levelGap > 0 && twice.level < twice.merit, `level ${twice.level} of ${twice.merit} Merit`);
});

test("Story's content bound: one docket play-through and the replay ceiling, from the live chapters, are pinned", () => {
  const bound = storyCreditCeiling(economy, storyEnv());
  assert.deepEqual({ chapters: bound.chapters, slots: bound.slots, firstPlay: bound.firstPlay, ceiling: Math.round(bound.ceiling) }, { chapters: 22, slots: 503, firstPlay: 10098, ceiling: 171336 }, "content or pay changed: restate docs/decisions/story-slot-pay.md SSP-3 and this pin");
  assert.ok(bound.firstPlay <= bound.ceiling);
  // The lead's target for a full first play-through by hand is about 70% of the curve (economy-story-curve.md).
  assert.ok(bound.firstPlayShare <= 0.7, `one docket play-through is ${(100 * bound.firstPlayShare).toFixed(1)}% of the curve`);
});

test("the Ladder's auto-continue watched at 1x levels within -5%..0% of the Ladder by hand, a half hour or an hour", () => {
  for (const minutes of [30, 60]) {
    const hand = sessionYield(economy, "ladder-hand", { sessionMinutes: minutes }).counted;
    const chain = ladderSession(economy, { minutes }).level;
    assert.ok(chain <= hand && chain >= hand * 0.95, `${minutes} min: chain ${chain} against ${hand} by hand`);
  }
});

// Owner row 145 (Dec 4): an auto-battle pays "Merit only … no tickets, and no card stamps, since the computer played
// the cards". The lead keeps it (Dec 22): Story already pays Tickets per bout on Auto. Changing it is the owner's call.
test("the Ladder's auto-battle pays no Tickets, watched or not: deliberate, owner row 145", () => {
  const table = economy.packs.earnRules.tables.find((entry) => entry.id === "auto-battle");
  assert.equal(table.rewards, "merit-only", "docs/owner-decisions.md row 145; change it only on the owner's call");
  assert.equal(ladderSession(economy).tickets, 0, "a half hour of the watched chain pays no Tickets");
  assert.ok(sessionYield(economy, "ladder-hand", { sessionMinutes: 30 }).tickets > 0, "the Ladder by hand does");
});
