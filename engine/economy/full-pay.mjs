// Full pay for Auto (content/packs.json earnRules.fullPay; owner, Dec 22: Auto must not be penalized). A match Auto
// played pays by a hand-rate view of the earn rules (`fullPay.rules` over earnRules): watched Auto pays as by hand, and
// Auto finished unwatched pays hand-rate Merit inside its Timesheet room, without tickets. Modes bounded by their
// content always pay in full; any other mode draws the Merit its Auto earned from a daily allowance of Merit, and past
// it the match pays by the base rules, by the minute. The Tickets and Stubs its Auto earned draw a daily allowance of
// their own (lead, Dec 22: so watched Auto cannot flood packs); past it, Auto's turns earn none (`ticketsUsedUp`). Both
// allowances' use is kept on the Timesheet ledger, under keys no Timesheet room counts, so they open, reset and merge
// with that ledger. Pure.
import { openTimesheet } from "./timesheet.mjs";

/** The Timesheet ledger keys the allowances' use is kept under: Merit, and Tickets as their worth in Stubs. */
export const FULL_PAY_LEDGER = "full-pay";
export const FULL_PAY_TICKETS_LEDGER = "full-pay-tickets";

/** `rules`' sections over `earn`'s: each section's keys over the base section's, a table's by its id. */
function overRules(earn, rules) {
  const { tables = {}, ...sections } = rules;
  const merged = Object.fromEntries(Object.entries(sections).map(([name, keys]) => [name, { ...earn[name], ...keys }]));
  return { ...earn, ...merged, tables: earn.tables.map((table) => ({ ...table, ...(tables[table.id] ?? {}) })) };
}

/**
 * The hand-rate view of the earn rules (fullPay.rules over earnRules); with `ticketsUsedUp`, also fullPay.ticketsUsedUp
 * over that: full pay once the day's Tickets are used up. Null without fullPay rules.
 */
export function fullPayEarnRules(earn, { ticketsUsedUp = false } = {}) {
  const rules = earn.fullPay?.rules;
  if (!rules) return null;
  const full = overRules(earn, rules);
  return ticketsUsedUp ? overRules(full, earn.fullPay.ticketsUsedUp ?? {}) : full;
}

/** Whether a match of this event kind is bounded by its content, so its Auto always pays in full. */
export const boundedByContent = (fullPay, event) => Boolean(event) && Boolean(fullPay?.boundedEvents?.includes(event));

/**
 * The full-pay allowances on `day`: in Merit, its size, what Auto drew of it and what is left; and the Tickets left
 * (Booster Tickets, rounded up, a Stub counting `stubRate` to one), and whether each is spent.
 */
export function fullPayStatus(fullPay, timesheetRules, state, day, stubRate = 1) {
  const allowance = fullPay.dayMerit;
  const ledger = openTimesheet(state.timesheet, timesheetRules, day);
  const used = Math.min(allowance, ledger.bySource?.[FULL_PAY_LEDGER] ?? 0);
  const ticketWorth = (fullPay.dayTickets ?? Infinity) * stubRate;
  const ticketWorthLeft = Math.max(0, ticketWorth - (ledger.bySource?.[FULL_PAY_TICKETS_LEDGER] ?? 0));
  // Tickets left round up: while any of the allowance is left, the next Auto bout still pays its Tickets in full.
  return { allowance, used, left: allowance - used, spent: allowance - used <= 0, ticketsLeft: Math.ceil(ticketWorthLeft / stubRate), ticketsSpent: ticketWorthLeft <= 0 };
}

/** The state with `amount` drawn from `day`'s allowance under the ledger key `key` (Merit by default). */
export function drawFullPay(timesheetRules, state, day, amount, key = FULL_PAY_LEDGER) {
  const drawn = Math.round(amount);
  if (!(drawn > 0)) return state;
  const ledger = openTimesheet(state.timesheet, timesheetRules, day);
  return { ...state, timesheet: { ...ledger, bySource: { ...ledger.bySource, [key]: (ledger.bySource[key] ?? 0) + drawn } } };
}

/**
 * Pays `input` through the context it belongs to (`contexts`: base, full, and full with the day's Tickets used up): the
 * base when Auto played none of it (`autoShare` 0) or the day's Merit allowance is spent, else full pay. A match
 * outside the modes bounded by their content draws its Auto part of the Merit, and of the Tickets and Stubs (in Stubs),
 * from the day's allowances. The payroll says how its Auto was paid (`autoPay`: "full", or "by-the-minute" once the
 * Merit allowance is spent), so the receipt can tell the player.
 */
export function payRouted({ base, full, noTickets }, pay, state, input, { autoShare, event, day }) {
  if (!full || !(autoShare > 0)) return base[pay](state, input);
  const fullPay = base.earn.fullPay;
  if (boundedByContent(fullPay, event)) return withAutoPay(full[pay](state, input), "full");
  const status = fullPayStatus(fullPay, base.timesheetRules, state, day, base.stubRate);
  if (status.spent) return withAutoPay(base[pay](state, input), "by-the-minute");
  const paid = (status.ticketsSpent ? noTickets : full)[pay](state, input);
  if (!paid.payroll.eligible) return paid;
  const share = Math.min(1, autoShare);
  const auto = autoPart(paid.payroll);
  const drewMerit = drawFullPay(base.timesheetRules, paid.state, day, auto.merit * share);
  const ticketWorth = (auto.tickets * base.stubRate + auto.stubs) * share;
  return withAutoPay({ ...paid, state: drawFullPay(base.timesheetRules, drewMerit, day, ticketWorth, FULL_PAY_TICKETS_LEDGER) }, "full");
}

/**
 * Lines only hand play earns (the Hands-on and Paid Time Off bonuses, engine/economy/hands-on.mjs and payroll.mjs): Auto
 * never drew them, so they draw no allowance. The ids are written here, not imported: an import here pulls 0.7 KB into the shell.
 */
const HAND_PLAY_LINES = new Set(["hands-on", "paid-time-off"]);
/** What the bout's own lines paid, without the hand-play bonuses: the pay Auto's share of the turns draws on. */
function autoPart(payroll) {
  const own = payroll.lines.filter((line) => !HAND_PLAY_LINES.has(line.id));
  const sum = (key) => own.reduce((total, line) => total + (line[key] ?? 0), 0);
  return { merit: sum("merit"), tickets: sum("tickets"), stubs: sum("stubs") };
}

const withAutoPay = (paid, autoPay) => (paid.payroll.eligible ? { ...paid, payroll: { ...paid.payroll, autoPay } } : paid);
