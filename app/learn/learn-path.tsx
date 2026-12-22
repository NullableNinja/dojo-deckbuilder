// The Learn hub's training path (design study W1-13): one vertical line of steps, Quick Start (a reading, Learn's first
// step since Quick Start folded into Learn, Dec 18), Orientation Day, the four Fundamentals exams and the certificate,
// each with its examiner's portrait and one state, drawn by tokens: passed (a brass "Certified" stamp), open (an ember ring
// and the step's own button, in place) and sealed (a dashed rail, a lock, muted text). A meter says how far along the five
// steps the player is; the reading is not one of them. Presentation only: progress is read, never written.
import { useState, type ReactNode } from "react";
import { fighterIllustrationUrl } from "../cards/card-art";
import { matchEdition } from "../result/match-printing";
import { serializeRoute } from "../shell/routing";
import { certified, EXAMINERS, examOpen, practiceFor, readFundamentals, type Examiner } from "./fundamentals";
import { examFighterId, examRoster, launchExam } from "./exam-launch";
import { launchKata } from "./kata-launch";
import { readKataProgress } from "./kata-progress";
import { launchOrientation, needsOrientation, orientationStatus } from "./orientation-launch";
import { ShellIcon } from "../shell/shell-icons";

type StepState = "passed" | "open" | "sealed";
/** `action(primary)`: the step's own button; only the path's next step (the first open one) is the ember primary. */
type Step = { id: string; title: string; line: string; state: StepState; portrait: string | null; action?: (primary: boolean) => ReactNode; more?: ReactNode; reading?: boolean; word?: string };
const tone = (primary: boolean) => `button ${primary ? "primary" : "ghost"}`;

const portraitOf = (examiner: Examiner) => fighterIllustrationUrl({ name: examiner.name, catalogId: "" }) ?? null;
const STATE_WORDS: Record<StepState, string> = { passed: "Certified", open: "Open", sealed: "Sealed" };

/** The path's state, read once: Orientation, each exam (in order, each opening the next) and the certificate. */
function usePath(examiner?: string, problem?: string, focusProblem?: (node: HTMLButtonElement | null) => void) {
  const [progress] = useState(readFundamentals);
  const [practice] = useState(readKataProgress);
  // A veteran's Orientation reads done (W1-06); a skipped one stays open, says so and is not counted (review NAV-3).
  const [orientation] = useState(() => orientationStatus().declined ? "skipped" : needsOrientation() ? "open" : "passed");
  const orientationDone = orientation === "passed";
  const [fighterId] = useState(() => examFighterId(examRoster()));
  const edition = matchEdition("exam");
  const exams: Step[] = EXAMINERS.map((entry, index) => {
    const state: StepState = progress.passed[entry.id] ? "passed" : examOpen(progress, index) ? "open" : "sealed";
    const problems = state === "sealed" ? [] : practiceFor(entry, edition);
    return {
      id: entry.id, title: (entry as { pathTitle?: string }).pathTitle ?? entry.name, line: state === "sealed" ? `Pass Exam ${index} to open` : entry.lesson, state, portrait: portraitOf(entry),
      action: state === "open" ? (primary) => <>
        <button type="button" className={tone(primary)} onClick={() => launchExam(entry, fighterId, edition)} disabled={!fighterId}>Take the exam <span aria-hidden="true">→</span></button>
        <a className="text-link" href={serializeRoute({ page: "fundamentals" })}>Read the case file</a>
      </> : undefined,
      more: problems.length ? <details open={entry.id === examiner || undefined}><summary>Practice problems · optional</summary><ul>{problems.map((exercise) => <li key={exercise.id}>
        <button type="button" className="button ghost" ref={entry.id === examiner && exercise.id === problem ? focusProblem : undefined}
          onClick={() => launchKata(exercise, serializeRoute({ page: "learn", examiner: entry.id, problem: exercise.id }))}>
          {exercise.title}{practice[exercise.id]?.solvedAt ? " · Solved" : ""}
        </button>
      </li>)}</ul></details> : undefined,
    };
  });
  const orientationStep: Step = {
    id: "orientation", title: "Orientation Day", line: "One guided fight with the Crash Test Dummy · 2 min", state: orientationDone ? "passed" : "open", word: orientation === "skipped" ? "Skipped" : undefined, portrait: portraitOf(EXAMINERS[0]),
    action: (primary) => orientationDone ? <button type="button" className="button ghost" onClick={launchOrientation}>Replay Orientation</button>
      : <button type="button" className={tone(primary)} onClick={launchOrientation}>Fight the Dummy <span aria-hidden="true">→</span></button>,
  };
  // Quick Start is always open and never "next": a reading beside the path, so the ember stays on the first fight or exam.
  const quickStart: Step = {
    id: "quickstart", title: "Quick Start", line: "Set up and play your first turn, step by step · a short read", state: "open", portrait: null, reading: true,
    word: orientationDone ? "Reference" : "A short read", // quiet beside "Next", and reference once the first fight is done (review V4)
    action: () => <a className="button ghost" href={serializeRoute({ page: "quickstart" })}>Read Quick Start <span aria-hidden="true">→</span></a>,
  };
  const done = certified(progress);
  const certificate: Step = {
    id: "certificate", title: "Certified Recruit", line: done ? "All four exams passed. The Department filed your certificate." : "Pass all four exams for the certificate and its title.", state: done ? "passed" : "sealed", portrait: null,
    action: done ? () => <a className="button ghost" href={serializeRoute({ page: "fundamentals" })}>View your certificate</a> : undefined,
  };
  return [quickStart, orientationStep, ...exams, certificate];
}

/** The training path: a meter, then one step per row on a single rail. `examiner`/`problem`: a step and problem to focus. */
export function LearnPath({ examiner, problem, focusLesson, focusProblem }: { examiner?: string; problem?: string; focusLesson?: (node: HTMLLIElement | null) => void; focusProblem?: (node: HTMLButtonElement | null) => void }) {
  const steps = usePath(examiner, problem, focusProblem);
  const counted = steps.filter((step) => !step.reading).slice(0, -1); // Orientation and the four exams; the certificate is the finish line.
  const passed = counted.filter((step) => step.state === "passed").length;
  const next = steps.find((step) => step.state === "open" && !step.reading)?.id;
  return <section className="learn-path" aria-labelledby="learn-path-title">
    <header className="learn-path-head">
      <h2 id="learn-path-title">Training path</h2>
      {/* A landscape phone shows the reading here, one link in the header, so the ember next step stays on screen 1 (review V3). */}
      <a className="learn-path-read text-link" href={serializeRoute({ page: "quickstart" })}>Quick Start · a short read</a>
      <p className="learn-path-meter" role="img" aria-label={`${passed} of ${counted.length} steps done`}><b>{passed}</b> of {counted.length}<span aria-hidden="true">{counted.map((step) => <i key={step.id} className={step.state === "passed" ? "is-done" : ""} />)}</span></p>
    </header>
    <ol className="learn-steps">{steps.map((step) => <li key={step.id} className={`learn-step is-${step.state}${step.id === next ? " is-next" : ""}${step.reading ? " is-reading" : ""}`} aria-current={step.id === next ? "step" : undefined} ref={step.id === examiner ? focusLesson : undefined} tabIndex={step.id === examiner ? -1 : undefined}>
      <span className="learn-step-node" aria-hidden="true">{step.portrait ? <img src={step.portrait} alt="" loading="lazy" decoding="async" /> : step.reading ? <ShellIcon name="story" /> : <b>✓</b>}{step.state === "sealed" && <i className="learn-step-lock" />}</span>
      <div className="learn-step-copy">
        <span className="learn-step-state">{step.state === "passed" ? <i className="learn-step-stamp">{STATE_WORDS.passed}</i> : step.word ?? (step.id === next ? "Next" : STATE_WORDS[step.state])}</span>
        <h3>{step.title}</h3>
        <p>{step.line}</p>
        {step.action && <div className="learn-step-actions">{step.action(step.id === next)}</div>}
        {step.more}
      </div>
    </li>)}</ol>
  </section>;
}
