// What a Story Mode v2 bout the computer played pays (owner, Dec 12: "does the story mode not award any merit with auto
// on?"). Watch and Quick-file play the bout in the app, not on the mat, so no match filer runs for them: this files
// their receipt in the career once, through the one reward door (careerStore.fileResult; the receipt is built by
// app/story/story-bout-play.ts storyReceipt) and says what it paid. Story Mode is exempt from
// the Timesheet (content/packs.json earnRules.timesheet.exempt), so the payroll is never capped by it.
import { careerStore, type CareerStore, type Payroll } from "../career/career.ts";
import type { AutoReceipt } from "./story-bout-play.ts";
import { timesheetExemptWords } from "../career/timesheet-words.ts";

/**
 * Files the receipt through the reward door (once per bout: the career refuses an id it has paid). The door is the
 * career gate: without a career it pays nothing and says why. Null without a receipt.
 */
export function payStoryAuto(receipt: AutoReceipt | null | undefined, store: Pick<CareerStore, "fileResult"> = careerStore): Payroll | null {
  return receipt ? store.fileResult(receipt) : null;
}

/** The board's ticker line for what was paid: "+68 Merit · Story Mode: not counted against your daily Timesheet". */
export function payNote(payroll: Payroll | null): string | null {
  if (!payroll?.eligible || payroll.merit <= 0) return null;
  const exempt = payroll.lines.some((line) => line.id === "timesheet-exempt");
  return `+${payroll.merit} Merit${exempt ? ` · ${timesheetExemptWords()}` : ""}`;
}
