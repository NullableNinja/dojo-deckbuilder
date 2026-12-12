// The verdict shell: the box under a special match's result that says what the match meant for its mode (an exam
// passed, a case closed, a contract paid), then leads back to that mode. Presentation only: a verdict still files its
// own result and writes its own words; this shell owns the box, its label, the eyebrow, the optional stamp and the
// place of the way onward.
//
// Adopt where the shape is equal (Simple Design rule 4; Clean Code sweep lanes 41-46, one folder at a time):
// - app/result/exam-verdict.tsx, app/today/job-verdict.tsx, app/story/classic-chapter-verdict.tsx (the `.qr-verdict`
//   box: eyebrow, lines, way onward)
// - app/ladder/ladder-verdict.tsx (the `.field-verdict` box: the same shape)
// - app/result/case-verdict.tsx (the stamped box: `stamp` and `title`)
// Not a verdict: app/result/match-verdicts.tsx picks which verdict to show by event kind; it stays a table.
import type { ReactNode } from "react";
import { useId } from "react";
import "./verdict-panel.css";

/** A rubber stamp beside the verdict: `settled` inks it in the action colour (CASE CLOSED); otherwise it is soft ink (STILL OPEN). */
export type VerdictStamp = { text: string; settled: boolean };

export type VerdictPanelProps = {
  /** The mode the verdict belongs to; names the region for assistive tech when there is no title. */
  label: string;
  /** The small line on top: the mode and where in it (`The Fundamentals · Stage 2`). */
  eyebrow?: ReactNode;
  /** A heading for the verdict; when given it names the region instead of `label`. */
  title?: ReactNode;
  stamp?: VerdictStamp;
  /** The way onward, usually the result dock's `LeadOn` (app/result/result-primary.tsx). */
  onward?: ReactNode;
  children: ReactNode;
};

export function VerdictPanel({ label, eyebrow, title, stamp, onward, children }: VerdictPanelProps) {
  const titleId = useId();
  const naming = title ? { "aria-labelledby": titleId } : { "aria-label": label };
  return <section className={stamp ? "verdict-panel has-stamp" : "verdict-panel"} {...naming}>
    {stamp && <span className="verdict-panel-stamp" data-settled={stamp.settled} aria-hidden="true">{stamp.text}</span>}
    <div className="verdict-panel-body">
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      {title && <h3 id={titleId} className="verdict-panel-title">{title}</h3>}
      {children}
      {onward && <div className="verdict-panel-onward">{onward}</div>}
    </div>
  </section>;
}
