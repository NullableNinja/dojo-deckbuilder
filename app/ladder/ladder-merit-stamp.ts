// The "+N Merit" stamp on an auto-battled bout's report (design study W2-12). It reads the amount the payroll filed and
// never works it out again: a bout that paid nothing (no career, off the clock, Timesheet full, already paid) gets none.
import type { Payroll } from "../career/career";

/** The Merit the filed payroll paid for this bout, or null when it paid none. */
export const filedMeritStamp = (payroll: Pick<Payroll, "eligible" | "merit"> | null | undefined) =>
  payroll && payroll.eligible && payroll.merit > 0 ? payroll.merit : null;
