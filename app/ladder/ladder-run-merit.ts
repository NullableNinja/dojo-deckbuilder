// What a Ladder run filed in Merit, for the Run Report's headline: every bout of the run and its commendation, read
// back from the career's own receipts (the one reward door files each once, by match id). Nothing is added up twice
// and nothing is guessed: a bout the career never paid (a guest, a grudge match) simply has no receipt.
import { matchIdFor } from "../career/career.ts";
import { fieldRunReceiptId } from "../../engine/economy/payroll.mjs";
import { BOUT_MODE, boutSeedAt, type FieldRun } from "./ladder-run.ts";

type FiledReceipt = { matchId: string; merit?: number };

/** The match ids this run filed under: each bout's (rebuilt from the run's seeded draw) and the run's commendation. */
export function runMatchIds(run: FieldRun): Set<string> {
  const bouts = run.bouts.map((bout) => matchIdFor({ mode: BOUT_MODE, seed: boutSeedAt(run, bout.stop, bout.attempt ?? 0), fighters: [run.fighterId, bout.opponentId] }));
  return new Set([...bouts, fieldRunReceiptId(run.id)]);
}

/** The Merit the career's receipts show for this run, or null without a career (a guest's run files nothing). */
export function runMeritFiled(run: FieldRun, receipts: readonly FiledReceipt[] | null | undefined): number | null {
  if (!receipts) return null;
  const ids = runMatchIds(run);
  return receipts.reduce((sum, receipt) => sum + (ids.has(receipt.matchId) ? receipt.merit ?? 0 : 0), 0);
}
