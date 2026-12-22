// The two ways a spotlight step says what to do (docs/spotlight-tutorial-plan.md, Part 4): the guide's paper note, placed
// beside what it points at (the Forge), and the coach strip, one slim line that stands on the dock (the mat's guided
// match), so the HP row, the hand and the dock's button stay in view. Both read a StepView and only draw it.
import type { CSSProperties, RefObject } from "react";
import type { StepView } from "./tour-runner.ts";
import type { NotePlace } from "./spotlight-geometry.ts";

export type NoteProps = {
  noteRef: RefObject<HTMLElement | null>;
  headingRef: RefObject<HTMLHeadingElement | null>;
  place: NotePlace | null;
  /** The step in hand, or null for the outro (`outro` holds its words). */
  step: StepView | null;
  outro: string | null;
  /** The tour's title and this run's guide. */
  title: string;
  guide: { name: string; art?: string };
  ids: { id: string; titleId: string; textId: string };
  /** The step's whole words are shown (the note's Instructions, the strip's More). */
  expanded: boolean;
  onExpand: (open: boolean) => void;
  onNext: () => void;
  onPause: () => void;
  onSkip: () => void;
  onFinish: () => void;
};

const Portrait = ({ guide }: { guide: NoteProps["guide"] }) => <span className="tour-guide">{guide.art ? <img src={guide.art} alt="" /> : <b>{guide.name.slice(0, 1)}</b>}</span>;

/** Pause and Skip tour, both 44px: the tour never traps the player. */
const QuitButtons = ({ onPause, onSkip }: Pick<NoteProps, "onPause" | "onSkip">) => <>
  <button type="button" className="tour-quiet" onClick={onPause} aria-keyshortcuts="Escape">Pause</button>
  <button type="button" className="tour-quiet tour-quit" onClick={onSkip}>Skip tour</button>
</>;

/** The step's one forward button when it has one: Next on an explain step, Finish tour on the outro. */
function ForwardButton({ step, onNext, onFinish }: Pick<NoteProps, "step" | "onNext" | "onFinish">) {
  if (!step) return <button type="button" className="tour-next" onClick={onFinish}>Finish tour</button>;
  return step.kind === "explain" ? <button type="button" className="tour-next" onClick={onNext}>{step.nextLabel}</button> : null;
}

const noteStyle = (place: NotePlace | null): CSSProperties => {
  if (!place) return { visibility: "hidden" };
  return place.side === "strip-bottom" ? { left: place.left, bottom: 16, width: place.width } : { left: place.left, top: place.top, width: place.width };
};

/** The guide's paper note: portrait and name, the step's title and words, progress dots, and its buttons. */
export function GuideNote({ noteRef, headingRef, place, step, outro, title, guide, ids, expanded, onExpand, onNext, onPause, onSkip, onFinish, ready }: NoteProps & { ready: boolean }) {
  const strip = place?.side === "strip-top" || place?.side === "strip-bottom";
  const folded = strip && !expanded;
  return <section ref={noteRef} className={`tour-note is-${place?.side ?? "centre"}${folded ? " is-folded" : ""}`} data-tour-step={ids.id} style={noteStyle(place)} aria-labelledby={ids.titleId}>
    <span className="tour-note-tape" aria-hidden="true" />
    <span className="tour-guide-wrap" aria-hidden="true">
      <Portrait guide={guide} />
      <b className="tour-guide-name">{guide.name}</b>
    </span>
    <div className="tour-note-copy">
      <span className="tour-eyebrow">{title}{step && <> · <span className="tour-count">Step {step.number} of {step.total}</span></>}</span>
      <h2 id={ids.titleId} ref={headingRef} tabIndex={-1}>{step?.title ?? "All yours"}</h2>
      <p id={ids.textId} className={folded ? "sr-only" : undefined}>{step ? [step.text, step.more].filter(Boolean).join(" ") : outro}</p>
      {folded && step?.brief && <p className="tour-brief" aria-hidden="true">{step.brief}</p>}
      {step && <ol className="tour-dots" aria-hidden="true">{Array.from({ length: step.total }, (_, index) => <li key={index} className={index + 1 < step.number ? "is-done" : index + 1 === step.number ? "is-current" : undefined} />)}</ol>}
      <div className="tour-actions">
        <ForwardButton step={step} onNext={onNext} onFinish={onFinish} />
        {step?.kind === "do" && !(folded && step.brief) && <span className="tour-do-hint">{ready ? "Use the lit control" : "Getting it ready…"}</span>}
        {strip && <button type="button" className="tour-quiet" aria-expanded={expanded} aria-controls={ids.textId} onClick={() => onExpand(!expanded)}>{expanded ? "Hide instructions" : "Instructions"}</button>}
        {step && <QuitButtons onPause={onPause} onSkip={onSkip} />}
      </div>
    </div>
    {place?.pointer != null && <span className={`tour-pointer tour-pointer--${place.side}`} style={{ left: place.pointer }} aria-hidden="true" />}
  </section>;
}

/**
 * The coach strip: the action in one line (the step's brief, else its words) under "Step n of m", and under it
 * the lesson: a folded explain step's words (its lead-in), else the step's own words when its brief stood in for them,
 * cut to three lines. More shows every word; a screen reader always has them (the lit control is described by them, and the
 * overlay's live region reads each step out).
 */
export function CoachStrip({ noteRef, headingRef, place, step, outro, title, guide, ids, expanded, onExpand, onNext, onPause, onSkip, onFinish }: NoteProps) {
  const action = step ? step.brief ?? step.text : outro;
  const words = step ? [step.lead, step.text, step.more].filter(Boolean).join(" ") : outro;
  const lesson = step?.lead ?? (step?.brief ? step.text : null);
  const style: CSSProperties = place ? { left: place.left, top: place.top, width: place.width } : { visibility: "hidden" };
  return <section ref={noteRef} className={`tour-coach is-${place?.side ?? "coach-bottom"}${expanded ? " is-open" : ""}`} data-tour-step={ids.id} style={style} aria-labelledby={ids.titleId}>
    <div className="tour-coach-copy">
      <div className="tour-coach-head">
        <span aria-hidden="true"><Portrait guide={guide} /></span>
        <span className="tour-eyebrow">{step ? <span className="tour-count">Step {step.number} of {step.total}</span> : title}<span className="sr-only">, with {guide.name}</span></span>
        <span className="tour-coach-actions">
          <ForwardButton step={step} onNext={onNext} onFinish={onFinish} />
          {(lesson || step?.more) && <button type="button" className="tour-quiet" aria-expanded={expanded} aria-controls={ids.textId} onClick={() => onExpand(!expanded)}>{expanded ? "Less" : "More"}</button>}
          {step && <QuitButtons onPause={onPause} onSkip={onSkip} />}
        </span>
      </div>
      <h2 id={ids.titleId} ref={headingRef} tabIndex={-1} className="tour-coach-action">{action}</h2>
      {lesson && !expanded && <p className="tour-coach-lead" aria-hidden="true">{lesson}</p>}
      <p id={ids.textId} className={expanded ? "tour-coach-words" : "sr-only"}>{words}</p>
    </div>
  </section>;
}
