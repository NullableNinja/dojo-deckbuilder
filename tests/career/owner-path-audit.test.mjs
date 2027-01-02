// The owner-path pay audit's rules (lead, Dec 22; docs/decisions/economy-owner-path-audit.md), pinned on today's rules
// through the real Story engine and payroll (scripts/measure/owner-path-audit.mjs, seeded):
// 1. Story: every bout on Auto, watched at 1x or 2x, pays exactly what the same bout pays by hand (Merit, level
//    progress, Tickets: earnRules.fullPay, Story is bounded by its content), and a chapter's Gold Stars do not depend on
//    how its bouts were played.
// 2. Story is bounded by its content: one docket play-through and the most the replay rule can ever pay are computed
//    from the chapters and pinned, so content growth that moves them is seen.
// 3. The Ladder (lead, Dec 22): the auto-continue chain watched pays every bout as by hand, Tickets included, until the
//    day's full pay (earnRules.fullPay.dayMerit) is used; past it, by the minute, as before: an hour of the chain at 1x
//    levels within -5%..0% of the Ladder by hand on the base rules.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { ladderSession, storySession } from "../../scripts/measure/owner-path-audit.mjs";
import { sessionYield } from "../../scripts/measure/auto-pacing-measure.mjs";
import { storyCreditCeiling, storyEnv } from "../../scripts/measure/story-credit-measure.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { REEL_SAMPLE_DAY } from "../../scripts/measure/ladder-reels.mjs";
import { withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";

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

test("Story on Auto at 2x pays the same Merit, Tickets and level progress as by hand (earnRules.fullPay)", () => {
  const twice = storySession(economy, "auto2");
  assert.equal(twice.payGap, 0);
  assert.equal(twice.levelGap, 0);
  assert.equal(twice.level, twice.merit, `level ${twice.level} of ${twice.merit} Merit`);
});

test("Story's content bound: one docket play-through and the replay ceiling, from the live chapters, are pinned", () => {
  const bound = storyCreditCeiling(economy, storyEnv());
  assert.deepEqual({ chapters: bound.chapters, slots: bound.slots, firstPlay: bound.firstPlay, ceiling: Math.round(bound.ceiling) }, { chapters: 36, slots: 803, firstPlay: 31428, ceiling: 521481 }, "content or pay changed: restate docs/decisions/story-slot-pay.md SSP-3 and this pin");
  assert.ok(bound.firstPlay <= bound.ceiling);
  // The lead's target for a full first play-through by hand is about 70% of the curve (economy-story-curve.md).
  assert.ok(bound.firstPlayShare <= 0.7, `one docket play-through is ${(100 * bound.firstPlayShare).toFixed(1)}% of the curve`);
});

test("the Ladder's watched chain pays as by hand until the day's full pay is used, then by the minute", () => {
  const { dayMerit } = economy.packs.earnRules.fullPay;
  const base = loadEconomy({ packs: withoutHandsOn(withoutFullPay(economy.packs)) });
  const hand = sessionYield(economy, "ladder-hand", { sessionMinutes: 30 });
  const short = ladderSession(economy, { minutes: 10 });
  assert.ok(short.merit < dayMerit, "ten minutes of the chain stay inside the day's full pay");
  assert.equal(short.level, short.merit, "inside it, all of it counts toward the level");
  assert.ok(short.tickets > 0, "and it pays Tickets");
  const chain = ladderSession(economy, { minutes: 30 });
  assert.ok(chain.merit > dayMerit, `a half hour of the chain uses the day's full pay: ${chain.merit} of ${dayMerit}`);
  assert.ok(chain.merit <= dayMerit + ladderSession(base, { minutes: 30 }).merit, "past it, no more than the everyday rate adds");
  assert.ok(chain.level >= dayMerit && chain.level < chain.merit, `the full pay counts in full, the rest by the minute: ${chain.level} of ${chain.merit}`);
  assert.ok(chain.level > hand.counted, `per bout as by hand, so faster than by hand per minute: ${chain.level} against ${hand.counted}`);
  // Past the day's full pay the base rules pay: an hour, or a half hour, of the chain at 1x levels within -5%..0% of the
  // Ladder by hand (OPA-3). The fast guard, on the pinned day; every Building Notice: tests/career/ladder-notice-pacing.test.mjs.
  // Both sides count the session's last, partial bout by time (the faithful rate, lead, Jan 2).
  for (const minutes of [30, 60]) {
    const byHand = sessionYield(base, "ladder-hand", { sessionMinutes: minutes, partialBout: true }).counted;
    const late = ladderSession(base, { minutes, reelDay: REEL_SAMPLE_DAY, partialBout: true }).level;
    assert.ok(late <= byHand && late >= byHand * 0.95, `${minutes} min past full pay on ${REEL_SAMPLE_DAY}: chain ${late} against ${byHand} by hand`);
  }
});

// Owner row 145 (Dec 4) made the auto-battle "Merit only … no tickets". The owner's Dec 22 call ("Auto must not be
// penalized"; the lead's decisions, docs/decisions/auto-rewards/auto-full-pay.md) restores Tickets to a watched Ladder
// bout on full pay; the base table stays Merit only, for play past it.
test("the Ladder's watched auto-battle pays Tickets on full pay; past it, Merit only", () => {
  const base = economy.packs.earnRules.tables.find((entry) => entry.id === "auto-battle");
  assert.equal(base.rewards, "merit-only", "the everyday rate, past full pay");
  assert.equal(economy.packs.earnRules.fullPay.rules.tables["auto-battle"].rewards, "full");
  assert.ok(ladderSession(economy).tickets > 0, "a half hour of the watched chain pays Tickets");
  assert.ok(sessionYield(economy, "ladder-hand", { sessionMinutes: 30 }).tickets > 0, "as the Ladder by hand does");
  assert.equal(ladderSession(loadEconomy({ packs: withoutHandsOn(withoutFullPay(economy.packs)) })).tickets, 0, "past full pay, none");
});

// The audit runs on a pinned day (lead, Dec 24): the Ladder's reels are dealt on ladder-reels REEL_SAMPLE_DAY, never on
// the clock, whose Building Notice changed the reels and so this suite's verdict from one day to the next.
test("the Ladder's chain is measured on a pinned day and reads no clock", () => {
  const base = loadEconomy({ packs: withoutHandsOn(withoutFullPay(economy.packs)) });
  const RealDate = Date;
  const clockRead = () => { throw new Error("the audit read the clock"); };
  globalThis.Date = class extends RealDate {
    constructor(...args) { if (!args.length) clockRead(); super(...args); }
    static now() { return clockRead(); }
  };
  try {
    // A day no other test has dealt, so its reel sample is made here, with the clock refused.
    const pinned = ladderSession(base, { minutes: 30, reelDay: REEL_SAMPLE_DAY });
    const other = ladderSession(base, { minutes: 30, reelDay: "2026-12-24" });
    assert.ok(pinned.level > 0 && other.level > 0);
    assert.deepEqual(ladderSession(base, { minutes: 30 }), pinned, "the default is the pinned day");
  } finally {
    globalThis.Date = RealDate;
  }
});
