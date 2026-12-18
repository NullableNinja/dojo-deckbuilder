// #learn, "Learn the mat": the next lesson (resume a saved Orientation or exam, or the first exam not yet passed) and
// the training path of Orientation Day, the Fundamentals exams and the optional Kata problems.
import { useEffect, useRef, useState } from "react";
import { storedDuelToResume } from "../mat/saved-match";
import { CollectionMode } from "../play/collection-mode";
import { savedDuelEvent } from "../play/launch-queue";
import { useModeAccess } from "../play/mode-gate";
import { matchEdition } from "../result/match-printing";
import { serializeRoute } from "../shell/routing";
import { EXAMINERS, examOpen, practiceFor, readFundamentals } from "./fundamentals";
import { launchKata } from "./kata-launch";
import { readKataProgress } from "./kata-progress";
import { launchOrientation, needsOrientation, orientationStatus } from "./orientation-launch";
import "./learn-page.css";

function NextLesson() {
  const [orientationDue] = useState(needsOrientation);
  const [saved] = useState(() => storedDuelToResume() ? savedDuelEvent() : null);
  const [progress] = useState(readFundamentals);
  const next = EXAMINERS.find((entry) => !progress.passed[entry.id]);
  const exam = EXAMINERS.find((entry) => entry.id === saved?.id);
  const lesson = saved?.kind === "orientation" ? "Orientation Day" : saved?.kind === "exam" && exam ? `your exam with ${exam.name}` : null;
  return <section className="learn-next paper-stack" aria-labelledby="learn-next-title">
    <span className="eyebrow">Your next lesson</span>
    {lesson ? <><h2 id="learn-next-title">Resume {lesson}</h2><p>Your fight is saved at the last move.</p><a className="button primary" href={serializeRoute({ page: "playtest", format: "quick-duel" })}>Return to the mat</a></>
      : orientationDue ? <><h2 id="learn-next-title">Orientation Day</h2><p>One guided fight. Learn the turn, build Focus, and block the Dummy’s attack.</p><button className="button primary" type="button" onClick={launchOrientation}>Start Orientation Day</button></>
      : next ? <><h2 id="learn-next-title">Your exam with {next.name}</h2><p>{next.lesson}</p><a className="button primary" href={serializeRoute({ page: "fundamentals" })}>Open the next exam</a></>
      : <><h2 id="learn-next-title">Certified Recruit</h2><p>You passed all four exams. Practice a technique or review a rule before your next bout.</p><a className="button primary" href={serializeRoute({ page: "fundamentals" })}>View your certificate</a></>}
  </section>;
}

export default function LearnPage({ examiner, problem }: { examiner?: string; problem?: string }) {
  const [progress] = useState(readFundamentals);
  const [practice] = useState(readKataProgress);
  const [orientation] = useState(orientationStatus);
  const kata = useModeAccess().forMode("kata");
  const edition = matchEdition("exam");
  const focusLesson = useRef<HTMLLIElement>(null);
  const focusProblem = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!examiner) return;
    const frame = window.requestAnimationFrame(() => (focusProblem.current ?? focusLesson.current)?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [examiner, problem]);
  return <main className="page-shell shell learn-page" aria-labelledby="learn-title">
    <header className="learn-heading"><h1 id="learn-title">Learn the mat</h1><p>Start with a guided fight. Build the rest of your game one lesson at a time.</p></header>
    <NextLesson />
    <section className="learn-curriculum" aria-labelledby="learn-curriculum-title">
      <h2 id="learn-curriculum-title">Training path</h2>
      <p>Pass each exam to open the next. Practice problems are optional.</p>
      <ol className="learn-lessons">
        <li className="paper-stack"><h3>Orientation Day</h3><p>One guided bout with the Crash Test Dummy.</p><button className="button ghost" type="button" onClick={launchOrientation}>{orientation.won ? "Replay Orientation" : "Play Orientation"}</button></li>
        {EXAMINERS.map((entry, index) => {
          const passed = Boolean(progress.passed[entry.id]);
          const open = examOpen(progress, index);
          const problems = practiceFor(entry, edition);
          return <li key={entry.id} className="paper-stack" ref={entry.id === examiner ? focusLesson : undefined} tabIndex={entry.id === examiner ? -1 : undefined}>
            <span className="eyebrow">Exam {index + 1} · {passed ? "Passed" : open ? "Available" : `Pass Exam ${index} to open`}</span>
            <h3>{entry.name}</h3><p>{entry.lesson}</p>
            {open && problems.length > 0 && <details open={entry.id === examiner || undefined}><summary>Practice problems</summary><ul>{problems.map((exercise) => <li key={exercise.id}>
              <button type="button" className="button ghost" ref={entry.id === examiner && exercise.id === problem ? focusProblem : undefined}
                onClick={() => launchKata(exercise, serializeRoute({ page: "learn", examiner: entry.id, problem: exercise.id }))}>
                {exercise.title}{practice[exercise.id]?.solvedAt ? " · Solved" : ""}
              </button>
            </li>)}</ul></details>}
            {open && !passed && <a className="button ghost" href={serializeRoute({ page: "fundamentals" })}>Open exam case file</a>}
          </li>;
        })}
      </ol>
    </section>
    <section className="learn-reference" aria-labelledby="learn-reference-title">
      <h2 id="learn-reference-title">Practice and reference</h2>
      <ul className="learn-links">
        <li><a className="button ghost" href={serializeRoute({ page: "quickstart" })}>Quick Start · your first turn</a></li>
        <li><a className="button ghost" href={serializeRoute({ page: "manual" })}>Field Manual</a></li>
        {kata?.open !== false && <li><a className="button ghost" href={serializeRoute({ page: "kata" })}>Practice shelf · Kata Problems</a></li>}
      </ul>
    </section>
    <aside className="learn-preferences paper-stack" aria-labelledby="learn-preferences-title">
      <h2 id="learn-preferences-title">Training preferences</h2>
      <CollectionMode />
      <ul className="learn-links">
        <li><a className="button ghost" href={serializeRoute({ page: "settings", tab: "play", setting: "motion" })}>Motion</a></li>
        <li><a className="button ghost" href={serializeRoute({ page: "settings", tab: "play", setting: "audio" })}>Audio</a></li>
        <li><a className="button ghost" href={serializeRoute({ page: "settings", tab: "play", setting: "hand-layout" })}>Hand layout</a></li>
      </ul>
    </aside>
  </main>;
}
