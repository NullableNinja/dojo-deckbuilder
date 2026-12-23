// Auto's full pay in tests (content/packs.json earnRules.fullPay, engine/economy/full-pay.mjs): a career whose day of
// full pay is used up, so a test can pin how Auto pays past it, by the minute (the base earn rules).
import { drawFullPay } from "../../engine/economy/full-pay.mjs";
import { economy } from "../../app/career/career.ts";

/** `state` with `day`'s full-pay allowance used up: Auto in the Ladder, Quick Duel and Boss Blitz then pays by the minute. */
export const spendFullPay = (state, day) => drawFullPay(economy.timesheetRules, state, day, economy.packs.earnRules.fullPay.dayMerit);

/** `packs` without full pay: the base earn rules alone, for a test of a mechanism they hold (the Timesheet, the speed weights). */
export function withoutFullPay(packs) {
  const { fullPay: _fullPay, ...earnRules } = packs.earnRules;
  return { ...packs, earnRules };
}

/** `packs` without the Hands-on bonus (earnRules.handsOn), for a test of a mechanism that hand pay alone shows. */
export function withoutHandsOn(packs) {
  const { handsOn: _handsOn, ...earnRules } = packs.earnRules;
  return { ...packs, earnRules };
}

/** A payroll's totals before its Hands-on bonus: what the bout itself paid, to compare with the same bout on Auto. */
export function beforeHandsOn(payroll) {
  const bonus = payroll.lines.find((line) => line.id === "hands-on") ?? { merit: 0, counted: 0, stubs: 0 };
  return { ...payroll, merit: payroll.merit - bonus.merit, counted: payroll.counted - bonus.counted, stubs: payroll.stubs - bonus.stubs, lines: payroll.lines.filter((line) => line !== bonus) };
}
