// Auto's full pay in tests (content/packs.json earnRules.fullPay, engine/economy/full-pay.mjs): a career whose day of
// full pay is used up, so a test can pin how Auto pays past it, by the minute (the base earn rules).
import { drawFullPay } from "../../engine/economy/full-pay.mjs";
import { economy } from "../../app/career/career.ts";

/** `state` with `day`'s full-pay allowance used up: Auto in the Ladder, Quick Duel and Boss Blitz then pays by the minute. */
export const spendFullPay = (state, day) => drawFullPay(economy.timesheetRules, state, day, economy.packs.earnRules.fullPay.hours * economy.packs.earnRules.fullPay.handMeritPerHour);

/** `packs` without full pay: the base earn rules alone, for a test of a mechanism they hold (the Timesheet, the speed weights). */
export function withoutFullPay(packs) {
  const { fullPay: _fullPay, ...earnRules } = packs.earnRules;
  return { ...packs, earnRules };
}
