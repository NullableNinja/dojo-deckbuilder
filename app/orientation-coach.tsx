// Orientation Day on the mat: the Orientation Officer's card, the part of the mat it points at, and the
// graduation receipt. Lessons come from app/orientation.ts; the engine plays a normal Quick Duel underneath.
import { useEffect, useRef, useState } from "react";
import { fighterIllustrationUrl } from "./card-art";
import { currentLesson, finishedLessons, LESSONS, type Lesson, type LessonId, type OrientationFacts } from "./orientation.ts";
import { completeOrientation } from "./orientation-launch.ts";
import { launchDailyBout } from "./daily-launch.ts";
import { navigate } from "./routing";
import { playFoley } from "./paper-foley";
import "./orientation.css";

const OFFICER_ART = fighterIllustrationUrl({ name: "Coach Karen", catalogId: "" });

/** Which lessons are filed, and the one to show now. Each lesson is shown once per orientation. */
export function useOrientation(facts: OrientationFacts | null) {
  const [seen, setSeen] = useState<Set<LessonId>>(() => new Set());
  const [skipped, setSkipped] = useState(false);
  const shown = useRef(new Set<LessonId>());
  const finished = facts ? finishedLessons(facts, seen, shown.current) : [];
  useEffect(() => {
    if (finished.length) setSeen((current) => new Set([...current, ...finished]));
  }, [finished.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const lesson = facts && !skipped ? currentLesson(facts, seen) : null;
  if (lesson) shown.current.add(lesson.id);
  useEffect(() => { if (lesson) playFoley("tick"); }, [lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    lesson,
    progress: { filed: seen.size, total: LESSONS.length },
    dismiss: (id: LessonId) => setSeen((current) => new Set([...current, id])),
    skip: () => setSkipped(true),
    skipped,
  };
}

/** The Officer's note: floating over the mat, or `inline` inside the Ascend desk (which is a modal). */
export function OrientationCoach({ lesson, progress, inline = false, onDismiss, onSkip }: { lesson: Lesson; progress: { filed: number; total: number }; inline?: boolean; onDismiss: () => void; onSkip: () => void }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(false), [lesson.id]);
  if (collapsed && !inline) return <button type="button" className="orientation-chip" onClick={() => setCollapsed(false)} aria-label={`Show the Orientation Officer: ${lesson.title}`}><img src={OFFICER_ART} alt="" /><span>Officer's note</span></button>;
  return <aside className={`orientation-coach${inline ? " orientation-coach--inline" : ""}`} aria-labelledby={`orientation-title-${lesson.id}`} aria-live="polite">
    <span className="orientation-officer" aria-hidden="true">{OFFICER_ART && <img src={OFFICER_ART} alt="" />}</span>
    <div className="orientation-copy">
      <span className="orientation-eyebrow">Orientation Day · note {Math.min(progress.total, progress.filed + 1)} of {progress.total}</span>
      <h2 id={`orientation-title-${lesson.id}`}>{lesson.title}</h2>
      <p>{lesson.text}</p>
      <div className="orientation-actions">
        <button type="button" className="orientation-ok" onClick={onDismiss}>{lesson.done ? "Got it" : "Got it →"}</button>
        {!inline && <button type="button" className="orientation-quiet" onClick={() => setCollapsed(true)}>Hide note</button>}
        <button type="button" className="orientation-quiet" onClick={onSkip}>Skip orientation</button>
      </div>
    </div>
  </aside>;
}

/** On the result certificate: the Certificate of Orientation and where to go next. */
export function OrientationDiploma({ won }: { won: boolean }) {
  useEffect(() => completeOrientation(won), [won]);
  return <section className="orientation-diploma" aria-labelledby="orientation-diploma-title">
    <span className="orientation-diploma-seal" aria-hidden="true">ORIENTED</span>
    <div>
      <span className="eyebrow">Department of Competitive Safety · Form OR-1</span>
      <h3 id="orientation-diploma-title">Certificate of Orientation</h3>
      <p>{won ? "You knocked out the Crash Test Dummy on your first day. The literature has advanced." : "The Dummy won, which is what Dummies are for. You know the whole round now, and that is the point of Orientation Day."}</p>
      <div className="orientation-next">
        <button type="button" className="button primary" onClick={() => launchDailyBout()}>Fight today's Daily Bout</button>
        <button type="button" className="button ghost" onClick={() => navigate({ page: "cards" })}>Browse the cards</button>
      </div>
    </div>
  </section>;
}
