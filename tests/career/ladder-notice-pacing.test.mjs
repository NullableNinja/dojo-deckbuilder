// OPA-3 on every Building Notice (lead, Dec 24; docs/decisions/economy-owner-path-audit.md): past the day's full pay,
// the Ladder's watched auto-continue chain at 1x counts −5%..0% of the Ladder by hand at a half hour and at an hour, and
// the stop's watched reel at an hour, on one pinned day per notice in the deck (ladder-reels noticeDays), never the
// clock's day. Each way's factor (earnRules.clearance.watchedReelShare) is the middle of those that fit every notice.
// Slow tier, the tripwire: each notice deals its own reel sample. The fast tier checks the pinned day only.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { MEMOS } from "../../engine/run/memo.mjs";
import { BAND_SESSIONS, WATCHED_BAND, watchedBandRatios, watchedReelShareFor } from "../../scripts/measure/auto-pacing-measure.mjs";
import { noticeDays } from "../../scripts/measure/ladder-reels.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";

const base = loadEconomy({ packs: withoutHandsOn(withoutFullPay(economy.packs)) });
const SHARES = economy.packs.earnRules.clearance.watchedReelShare;
const WAYS = [["ladder-chain-watched", "auto-continue-watched", "the auto-continue chain"], ["ladder-watched", "ladder-watched", "the stop's reel"]];

test("every Building Notice in the deck has a pinned day", () => {
  const days = noticeDays();
  assert.deepEqual(days.map(({ notice }) => notice), MEMOS.map((memo) => memo.id));
  assert.equal(new Set(days.map(({ day }) => day)).size, days.length);
});

test("OPA-3: on every notice's pinned day, each watched way at 1x counts −5%..0% of the Ladder by hand", () => {
  assert.deepEqual(BAND_SESSIONS["ladder-chain-watched"], [30, 60], "the chain is held at a half hour and an hour");
  for (const [way, , label] of WAYS) {
    for (const { notice, day, minutes, ratio } of watchedBandRatios(base, way)) {
      assert.ok(ratio >= WATCHED_BAND[0] && ratio <= WATCHED_BAND[1], `${label}, ${notice} (${day}), ${minutes} min: ${(100 * ratio).toFixed(1)}% of the Ladder by hand`);
    }
  }
});

test("each way's factor is the measure's calibration across every notice (the band's middle)", () => {
  // The chain's window is one thousandth wide today (economy-owner-path-audit.md, "Known brittleness"): a change to the
  // reels or to the Ladder by hand that closes it makes the calibration null and fails here first.
  for (const [way, source, label] of WAYS) assert.equal(SHARES[source], watchedReelShareFor(base, way), `${label}: the data is the calibration`);
});
