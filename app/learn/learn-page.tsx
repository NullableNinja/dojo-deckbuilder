// #learn, "Learn the mat": a lesson left on the mat to resume, then the training path (app/learn/learn-path.tsx) of
// Orientation Day, the Fundamentals exams and their optional Kata problems, then practice, reference and preferences.
// On a phone held upright the page is one screen (app/ui/pf-screen.tsx): the whole page scrolls in its body.
import { useEffect, useRef, useState } from "react";
import { storedDuelToResume } from "../mat/saved-match";
import { CollectionMode } from "../play/collection-mode";
import { savedDuelEvent } from "../play/launch-queue";
import { useModeAccess } from "../play/mode-gate";
import { serializeRoute } from "../shell/routing";
import { PfScreen } from "../ui/pf-screen";
import { EXAMINERS } from "./fundamentals";
import { LearnPath } from "./learn-path";
import "./learn-page.css";

/** A fight left on the mat mid-lesson is the one next step: resume it. Otherwise the path below is the next lesson. */
function ResumeLesson() {
  const [saved] = useState(() => storedDuelToResume() ? savedDuelEvent() : null);
  const exam = EXAMINERS.find((entry) => entry.id === saved?.id);
  const lesson = saved?.kind === "orientation" ? "Orientation Day" : saved?.kind === "exam" && exam ? `your exam with ${exam.name}` : null;
  if (!lesson) return null;
  return <section className="learn-next paper-stack" aria-labelledby="learn-next-title">
    <span className="eyebrow">Your next lesson</span>
    <h2 id="learn-next-title">Resume {lesson}</h2><p>Your fight is saved at the last move.</p><a className="button primary" href={serializeRoute({ page: "playtest", resume: true })}>Return to the mat</a>
  </section>;
}

export default function LearnPage({ examiner, problem }: { examiner?: string; problem?: string }) {
  const kata = useModeAccess().forMode("kata");
  const focusLesson = useRef<HTMLLIElement>(null);
  const focusProblem = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!examiner) return;
    const frame = window.requestAnimationFrame(() => (focusProblem.current ?? focusLesson.current)?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [examiner, problem]);
  return <main className="page-shell shell learn-page" aria-labelledby="learn-title"><PfScreen key={`${examiner ?? ""}/${problem ?? ""}`}>
    <header className="learn-heading"><h1 id="learn-title">Learn the mat</h1><p>Start with a guided fight. Build the rest of your game one lesson at a time.</p></header>
    <ResumeLesson />
    <LearnPath examiner={examiner} problem={problem} focusLesson={(node) => { focusLesson.current = node; }} focusProblem={(node) => { focusProblem.current = node; }} />
    <section className="learn-reference" aria-labelledby="learn-reference-title">
      <h2 id="learn-reference-title">Practice and reference</h2>
      <ul className="learn-links">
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
  </PfScreen></main>;
}
