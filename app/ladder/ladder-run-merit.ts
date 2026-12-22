// What a Ladder run filed in Merit, for the Run Report's headline: everything the career's receipts file under this
// run's id (lead, Dec 22: the figure matches what the player actually got). Every Ladder receipt carries the run's id:
// its bouts (the bout's setup event names the run, and the receipt keeps it), its commendation, and its route and
// objective awards. Nothing is added up twice and nothing is guessed.
import type { FieldRun } from "./ladder-run.ts";

type FiledReceipt = { merit?: number; runId?: string };

/** The Merit the career's receipts show for this run, or null without a career (a guest's run files nothing). */
export function runMeritFiled(run: FieldRun, receipts: readonly FiledReceipt[] | null | undefined): number | null {
  if (!receipts) return null;
  return receipts.reduce((sum, receipt) => sum + (receipt.runId === run.id ? receipt.merit ?? 0 : 0), 0);
}
