// OPA-3 on every Building Notice (lead, Dec 24; docs/decisions/economy-owner-path-audit.md): past the day's full pay,
// the Ladder's watched auto-continue chain at 1x counts −5%..0% of the Ladder by hand at a half hour and at an hour, and
// the stop's watched reel at an hour, on one pinned day per notice in the deck (ladder-reels noticeDays), never the
// clock's day. Each way's factor (earnRules.clearance.watchedReelShare) is the middle of those that fit every notice
// (asserted in the fast tier, tests/career/reel-seconds-credit.test.mjs). Slow tier: each notice deals its own reel sample.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { MEMOS } from "../../engine/run/memo.mjs";
import { BAND_SESSIONS, WATCHED_BAND, watchedBandRatios } from "../../scripts/measure/auto-pacing-measure.mjs";
import { noticeDays } from "../../scripts/measure/ladder-reels.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";

const base = loadEconomy({ packs: withoutHandsOn(withoutFullPay(economy.packs)) });
const WAYS = [["ladder-chain-watched", "the auto-continue chain"], ["ladder-watched", "the stop's reel"]];

test("every Building Notice in the deck has a pinned day", () => {
  const days = noticeDays();
  assert.deepEqual(days.map(({ notice }) => notice), MEMOS.map((memo) => memo.id));
  assert.equal(new Set(days.map(({ day }) => day)).size, days.length);
});

test("OPA-3: on every notice's pinned day, each watched way at 1x counts −5%..0% of the Ladder by hand", () => {
  assert.deepEqual(BAND_SESSIONS["ladder-chain-watched"], [30, 60], "the chain is held at a half hour and an hour");
  for (const [way, label] of WAYS) {
    for (const { notice, day, minutes, ratio } of watchedBandRatios(base, way)) {
      assert.ok(ratio >= WATCHED_BAND[0] && ratio <= WATCHED_BAND[1], `${label}, ${notice} (${day}), ${minutes} min: ${(100 * ratio).toFixed(1)}% of the Ladder by hand`);
    }
  }
});
