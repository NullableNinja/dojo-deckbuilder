// Full pay for Auto (content/packs.json earnRules.fullPay; owner, Dec 22: Auto must not be penalized). A match Auto
// played pays by a hand-rate view of the earn rules (`fullPay.rules` over earnRules): watched Auto pays as by hand, and
// Auto finished unwatched pays hand-rate Merit inside its Timesheet room, without tickets. Modes bounded by their
// content always pay in full; any other mode draws the Merit its Auto earned from a daily allowance of hand-play hours,
// and past it the match pays by the base rules, by the minute. The allowance's use is kept on the Timesheet ledger,
// under a key of its own that no Timesheet room counts, so it opens, resets and merges with that ledger. Pure.
import { openTimesheet } from "./timesheet.mjs";

/** The Timesheet ledger key the allowance's use is kept under. */
export const FULL_PAY_LEDGER = "full-pay";

/** The hand-rate view of the earn rules: each fullPay.rules section's keys over the base section's, a table's by its id. Null without fullPay rules. */
export function fullPayEarnRules(earn) {
  const rules = earn.fullPay?.rules;
  if (!rules) return null;
  const { tables = {}, ...sections } = rules;
  const merged = Object.fromEntries(Object.entries(sections).map(([name, keys]) => [name, { ...earn[name], ...keys }]));
  return { ...earn, ...merged, tables: earn.tables.map((table) => ({ ...table, ...(tables[table.id] ?? {}) })) };
}

/** Whether a match of this event kind is bounded by its content, so its Auto always pays in full. */
export const boundedByContent = (fullPay, event) => Boolean(event) && Boolean(fullPay?.boundedEvents?.includes(event));

/** The full-pay allowance on `day`: its size in Merit, what Auto drew of it, what is left, and that in minutes of hand play. */
export function fullPayStatus(fullPay, timesheetRules, state, day) {
  const allowance = Math.round(fullPay.hours * fullPay.handMeritPerHour);
  const ledger = openTimesheet(state.timesheet, timesheetRules, day);
  const used = Math.min(allowance, ledger.bySource?.[FULL_PAY_LEDGER] ?? 0);
  const left = allowance - used;
  return { allowance, used, left, minutesLeft: Math.floor((left / fullPay.handMeritPerHour) * 60), spent: left <= 0 };
}

/** The state with `merit` drawn from `day`'s allowance. */
export function drawFullPay(timesheetRules, state, day, merit) {
  const drawn = Math.round(merit);
  if (!(drawn > 0)) return state;
  const ledger = openTimesheet(state.timesheet, timesheetRules, day);
  return { ...state, timesheet: { ...ledger, bySource: { ...ledger.bySource, [FULL_PAY_LEDGER]: (ledger.bySource[FULL_PAY_LEDGER] ?? 0) + drawn } } };
}

/**
 * Pays `input` through the context it belongs to: the base when Auto played none of it (`autoShare` 0) or the day's
 * allowance is spent, else the hand-rate context `full`. A match outside the modes bounded by their content draws its
 * Auto part of the Merit paid from the allowance. The payroll says how its Auto was paid (`autoPay`: "full", or
 * "by-the-minute" once the allowance is spent), so the receipt can tell the player.
 */
export function payRouted(base, full, pay, state, input, { autoShare, event, day }) {
  if (!full || !(autoShare > 0)) return base[pay](state, input);
  const fullPay = base.earn.fullPay;
  if (boundedByContent(fullPay, event)) return withAutoPay(full[pay](state, input), "full");
  if (fullPayStatus(fullPay, base.timesheetRules, state, day).spent) return withAutoPay(base[pay](state, input), "by-the-minute");
  const paid = full[pay](state, input);
  if (!paid.payroll.eligible) return paid;
  return withAutoPay({ ...paid, state: drawFullPay(base.timesheetRules, paid.state, day, paid.payroll.merit * Math.min(1, autoShare)) }, "full");
}

const withAutoPay = (paid, autoPay) => (paid.payroll.eligible ? { ...paid, payroll: { ...paid.payroll, autoPay } } : paid);
