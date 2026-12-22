// Extra lines on the match result's receipt (app/result/match-result.tsx), one registry so an idea adds its own line
// (Hiring Round, Quota, Escalate, a practice redo) without editing the result page. APPEND-ONLY: add ONE entry, on its
// own line, at the end of RECEIPT_LINES; merge desks keep both sides. A line reads only the plain facts below and
// returns words, never a component or a number of its own making: every amount comes from the filed payroll.
// Framework-free, so Node tests read it.
import type { Payroll } from "../career/career.ts";

/** What a receipt line may read of the finished match. */
type ReceiptFacts = {
  /** The match's event kind (app/result/match-events.ts), if it is a special match. */
  kind?: string;
  won: boolean;
  /** A practice redo: nothing was filed (the earn gate, engine/economy/earn-rules.mjs). */
  practice: boolean;
  /** The match's own payroll, or null when none was filed. */
  payroll: Payroll | null;
  /** What the match's mode filed for it (a Job Board fee, a Ladder floor), as that mode's filer returned it. */
  event?: unknown;
  /** Taken over by "Finish it" and knocked out by your own last play (app/ladder/ladder-finish-it.tsx). */
  closedItYourself?: boolean;
};

/** One line on the receipt: a short label (its stamp word), and one sentence. */
export type ReceiptLine = { id: string; label: string; text: string };
type ReceiptLineRule = { id: string; read: (facts: ReceiptFacts) => Omit<ReceiptLine, "id"> | null };

export const RECEIPT_LINES: readonly ReceiptLineRule[] = [
  { id: "practice", read: ({ kind, practice }) => (practice ? { label: "Practice", text: kind === "daily" ? "Practice keeps your official Daily result and attendance as filed. There is no payout." : "A redo pays nothing and changes no record, stamp or run. Try the moment as often as you like." } : null) },
  { id: "finish-it", read: ({ closedItYourself }) => (closedItYourself ? { label: "Closed it yourself", text: "Auto set it up; you landed the knockout." } : null) },
];

/** The receipt lines this match shows, in registry order. */
export function receiptLines(facts: ReceiptFacts, rules: readonly ReceiptLineRule[] = RECEIPT_LINES): ReceiptLine[] {
  return rules.flatMap((rule) => { const line = rule.read(facts); return line ? [{ id: rule.id, ...line }] : []; });
}
