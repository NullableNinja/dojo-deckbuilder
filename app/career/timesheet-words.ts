// The Timesheet in words (docs/proposals/progression-plan.md §3.4): the brass meter's line, "Timesheet 310 / 750 today
// (+2 days banked)", and the payroll's "timesheet" line. One wording for the Ladder, the Standing Orders sheet, the
// "While you were out" slip and the payroll. Tiny and framework-free, so tests and any page can use it.
import packsJson from "../data/packs-rules.json" with { type: "json" };
import type { PayrollLine, TimesheetStatus } from "./career.ts";
import { formatAmount } from "../ui/amount.ts";

const TIMESHEET = (packsJson.earnRules as { timesheet?: { sources: Record<string, { label: string }>; exempt?: { label: string } } }).timesheet;
const SOURCES = TIMESHEET?.sources ?? {};

/** The source's name as the data gives it ("Ladder auto-battle"). */
export const sourceLabel = (source: string | undefined) => (source && SOURCES[source]?.label) || "Unattended play";

const days = (count: number) => `${count} day${count === 1 ? "" : "s"}`;

/** Today's spend and the separate carryover spend. */
function timesheetUsageWords(used: number, allowance: number) {
  const spentFromBank = Math.max(0, used - allowance);
  return `${formatAmount(Math.min(used, allowance))} / ${formatAmount(allowance)} today${spentFromBank ? ` · ${formatAmount(spentFromBank)} from carry-over` : ""}`;
}

/** "310 / 750 today", "+2 days carried over" (or "+140 carried over" for less than a day), and whether it is full.
 * Carried over, never "banked": the bank is Paid Time Off's alone (receipt copy pass A4). */
export function meterWords(status: Pick<TimesheetStatus, "used" | "allowance" | "carried" | "bankedDays" | "full">) {
  const bank = status.carried <= 0 ? null : status.bankedDays > 0 && status.carried === status.bankedDays * status.allowance ? `+${days(status.bankedDays)} carried over` : `+${status.carried} carried over`;
  const today = timesheetUsageWords(status.used, status.allowance);
  return {
    today, bank,
    full: status.full ? "Full until tomorrow" : null,
    sentence: `Timesheet ${today}${bank ? ` (${bank})` : ""}${status.full ? ". Full until tomorrow" : ""}`,
  };
}

/** The payroll's "timesheet" line as words. */
export function timesheetLineWords(line: Pick<PayrollLine, "source" | "charged" | "short" | "unpaid" | "used" | "allowance" | "carried">) {
  const label = sourceLabel(line.source);
  if (line.unpaid) return `Kept going unpaid · ${label}: no Merit filed`;
  const meter = timesheetUsageWords(line.used ?? 0, line.allowance ?? 0) + (line.carried ? ` · ${formatAmount(line.carried)} carried over` : "");
  if ((line.short ?? 0) > 0) return `Timesheet full · ${label}: ${formatAmount(line.short ?? 0)} Merit not paid (${meter})`;
  return `Timesheet · ${label}: ${formatAmount(line.charged ?? 0)} Merit charged (${meter})`;
}

/** The payroll's "timesheet-exempt" line: the data's own words ("Story Mode: not counted against your daily Timesheet"). */
export const timesheetExemptWords = () => TIMESHEET?.exempt?.label ?? "Not counted against your daily Timesheet";

/** The payroll's "paid-time-off" line: the bonus hand play drew from the bank, and what is left. */
export const paidTimeOffLineWords = (line: Pick<PayrollLine, "bank">) => `Paid Time Off bonus · ${formatAmount(line.bank ?? 0)} left in the bank`;

/** "Paid Time Off 240 / 720: your next hand-played bouts pay +50% Merit." */
export function paidTimeOffWords(status: { bank: number; cap: number; bonus: number }) {
  const bonus = `+${Math.round(status.bonus * 100)}%`;
  if (status.bank <= 0) return `Paid Time Off: none banked. Each hour away banks some; hand-played bouts then pay ${bonus} Merit.`;
  return `Paid Time Off ${formatAmount(status.bank)} / ${formatAmount(status.cap)}${status.bank >= status.cap ? " (full)" : ""}: your next hand-played bouts pay ${bonus} Merit until it is spent.`;
}

/**
 * Offline sparring's own daily share on the "While you were out" sheet: "Sparring pays up to 250 Merit a day." When
 * the share was full, what the bouts earned past it, and that the next day's share starts fresh.
 */
export function offlineShareWords({ share, short }: { share: number; short: number }) {
  const cap = `Sparring pays up to ${formatAmount(share)} Merit a day.`;
  if (short <= 0) return cap;
  return `${cap} That day's share filled up, so the other ${formatAmount(short)} Merit these bouts earned was not paid. The next day starts fresh, and every report still counts.`;
}
