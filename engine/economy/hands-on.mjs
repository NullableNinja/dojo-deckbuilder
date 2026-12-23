// The Hands-on bonus (content/packs.json earnRules.handsOn; lead, Dec 22: playing by hand must never be the slow way,
// and Auto must never be cut to get there). A bout pays extra for the turns you played yourself, pro rata (a take-over
// counts from the turn you took it): `meritShare` of the bout's own Merit, counted in full toward the level, and
// `ticketShare` of its Tickets' worth, paid as Ticket Stubs. Never charged to the Timesheet: it is hand play. Pure.
import { wholeMerit } from "./wallet.mjs";

/** The Hands-on bonus line's id on a payroll. */
const HANDS_ON_LINE = "hands-on";

/**
 * The payroll's "hands-on" line for a bout whose player played `handShare` of its turns (0 to 1), from the bout's
 * own `lines` (nothing else on the payroll), or null when it pays nothing. `stubRate`: Stubs to one Ticket.
 */
export function handsOnLine(rules, lines, handShare, stubRate) {
  if (!rules || !(handShare > 0)) return null;
  const share = Math.min(1, handShare);
  const merit = wholeMerit(lines.reduce((sum, line) => sum + (line.merit ?? 0), 0) * (rules.meritShare ?? 0) * share);
  const worth = lines.reduce((sum, line) => sum + (line.tickets ?? 0) * stubRate + (line.stubs ?? 0), 0);
  const stubs = Math.round(worth * (rules.ticketShare ?? 0) * share);
  return merit > 0 || stubs > 0 ? { id: HANDS_ON_LINE, merit, counted: merit, tickets: 0, stubs, share } : null;
}
