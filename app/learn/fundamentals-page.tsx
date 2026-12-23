// The Fundamentals (#fundamentals) as a case file read left to right: one exhibit per examiner (A The Dummy, B Alice,
// C Bob, D Formless), then the certificate. Folder tabs are the app's page tabs, so the file turns like every other
// pager (swipe, ‹ › counter, arrow keys, Home/End; app/ui/page-tabs.tsx). Each exhibit is the examiner's dossier: who
// they are, what they teach, the exam, recommended Kata Problems (practice, never a gate) and the techniques those
// use. Practice and techniques come from the printing the exam is dealt in, so a Second Printing exam links Second
// Printing problems and cards (#cards/second-printing/<id>). Passed exhibits are stamped and stay open to review; the
// next ones are sealed, not hidden. Which page opens, and the turn after a pass: app/learn/fundamentals-file.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fighterIllustrationUrl } from "../cards/card-art";
import { CharacterCard } from "../cards/character-card";
import { examinerCharacter } from "../cards/character-card-model.ts";
import { matchEdition } from "../result/match-edition";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import type { Edition } from "../play/editions";
import { EXAMINERS, FUNDAMENTALS, passedCount, practiceFor, readFundamentals, techniquesFor, type Examiner, type FundamentalsProgress } from "./fundamentals";
import { CERTIFICATE_PAGE, exhibitLetter, exhibitState, FILE_PAGES, fileShift, openingPage, readSeenPassed, rememberSeenPassed, sealedUntil, shiftAnnouncement, type ExhibitState, type FileShift } from "./fundamentals-file";
import { useModeAccess } from "../play/mode-gate";
import { LockedEntry, useOpensAt } from "../play/mode-link";
import { launchKata } from "./kata-launch";
import { readKataProgress } from "./kata-progress";
import { PageTabs, type PageAdvance, type PageTab } from "../ui/page-tabs";
import { paperScrollBehavior, prefersReducedMotion } from "../ui/paper-toast-context";
import { navigate, serializeRoute, type FundamentalsStudy } from "../shell/routing";
import "./fundamentals.css";
import { examFighterId, examRoster, launchExam, rememberExamFighter } from "./exam-launch";
import { useMediaQuery } from "../ui/use-media-query";
import { economy } from "../career/career";
import { fundamentalsIntro } from "./fundamentals-intro";
import { FighterPickerChip } from "../ui/fighter-picker-chip";
import { pickerFighter } from "../play/fighter-roster";

const FILE_ID = "fundamentals-file";
// How long the just-passed exhibit shows its fresh stamp before the file turns to the next page.
const SHIFT_DELAY_MS = 1100;

const portraitOf = (examiner: Examiner) => fighterIllustrationUrl({ name: examiner.name, catalogId: "" });
/** An examiner's optional lines from content/fundamentals.json: who examines (a guide doubling as examiner) and the line before the exam. */
function examinerNotes(examiner: Examiner): { note?: string; guide?: string } {
  const lines = examiner as { examinerNote?: string; guideLine?: string };
  return { note: lines.examinerNote, guide: lines.guideLine };
}

/** Fetches every examiner's portrait up front, so a page turn never slides in an empty photo frame. */
function usePortraitsPreloaded() {
  useEffect(() => { for (const examiner of EXAMINERS) { const url = portraitOf(examiner); if (url) new Image().src = url; } }, []);
}

const signedOn = (iso: string | undefined) => {
  const date = new Date(iso ?? "");
  return Number.isNaN(date.getTime()) ? "on file" : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

function exhibitStatus(state: ExhibitState, index: number, passedAt: string | undefined) {
  if (state === "passed") return `Signed off ${signedOn(passedAt)}`;
  return state === "open" ? "Open: your exam" : sealedUntil(index);
}

function fileTabs(progress: FundamentalsProgress): PageTab<string>[] {
  const hint = { passed: "Certified", open: "Open", sealed: "Sealed" } as const;
  return FILE_PAGES.map((id, index) => {
    const state = exhibitState(progress, index);
    return index === CERTIFICATE_PAGE
      ? { id, label: "Certificate", hint: state === "passed" ? "Filed" : "Sealed" }
      : { id, label: EXAMINERS[index].name, hint: `Exam ${index + 1} · ${hint[state]}` };
  });
}

/** Brings the file into view when it sits in the lower half of the screen (phones: below the hero), so the turn is seen. */
function revealFile() {
  const file = document.getElementById(`${FILE_ID}-panel`)?.closest(".page-tabs-shell");
  if (file && file.getBoundingClientRect().top > window.innerHeight / 2) file.scrollIntoView({ block: "start", behavior: paperScrollBehavior() });
}

/** After a pass the file waits a beat on the fresh stamp, then turns to the next page (at once with reduced motion). Turning by hand first cancels it. */
function useShiftAfterPass(shift: FileShift | null) {
  const [pending, setPending] = useState(shift !== null);
  const [advance, setAdvance] = useState<PageAdvance<string> | null>(null);
  // After the app has put the new page at its top (its own effect), on the next frame.
  useEffect(() => {
    if (!shift) return;
    const frame = window.requestAnimationFrame(revealFile);
    return () => window.cancelAnimationFrame(frame);
  }, [shift]);
  useEffect(() => {
    if (!shift || !pending) return;
    const timer = window.setTimeout(() => {
      setPending(false);
      setAdvance({ to: FILE_PAGES[shift.to], announce: shiftAnnouncement(shift.to) });
    }, prefersReducedMotion() ? 0 : SHIFT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [shift, pending]);
  return { advance, cancel: () => setPending(false) };
}

type ExhibitProps = { examiner: Examiner; index: number; progress: FundamentalsProgress; fighterId: string; edition: Edition; justPassed: boolean; studyProblem?: string; actionInto?: HTMLElement | null };

function Exhibit({ examiner, index, progress, fighterId, edition, justPassed, studyProblem, actionInto }: ExhibitProps) {
  const state = exhibitState(progress, index);
  const attempts = progress.attempts[examiner.id] ?? 0;
  const portrait = portraitOf(examiner);
  const titleId = `${examiner.id}-title`;
  // The exam button: the screen's action row on a phone held upright (actionInto), else pinned in the exhibit.
  const action = <div className={`exhibit-action${actionInto ? "" : " pf-pinned-cta"}`}>
    <button type="button" className={`button ${state === "passed" ? "ghost" : "primary"}`} onClick={() => launchExam(examiner, fighterId, edition)} disabled={state === "sealed" || !fighterId}>
      {state === "sealed" ? sealedUntil(index) : state === "passed" ? "Take it again" : "Take the exam"} {state !== "sealed" && <span aria-hidden="true">→</span>}
    </button>
  </div>;
  return <article className={`exhibit paper-stack is-${state}${justPassed ? " is-just-passed" : ""}`} aria-labelledby={titleId}>
    <figure className="exhibit-photo" aria-hidden="true">
      <span className="tape-strip exhibit-tape" />
      <CharacterCard fighter={examinerCharacter(examiner)} art={portrait} lazy={false} decorative />
      {state === "passed" && <span className="exhibit-stamp is-certified">Certified</span>}
      {state === "sealed" && <span className="exhibit-stamp is-sealed">Sealed</span>}
    </figure>
    <div className="exhibit-body">
      <p className="exhibit-label"><b>Exam {index + 1} of {EXAMINERS.length}</b><span>Exhibit {exhibitLetter(index)}</span><span className="exhibit-status">{exhibitStatus(state, index, progress.passed[examiner.id])}</span></p>
      <h2 id={titleId}>{examiner.name}</h2>
      {/* An examiner who is also your guide says so (SN-123): the double role is on purpose, not a reused name. */}
      {examinerNotes(examiner).note && <p className="exhibit-examiner">{examinerNotes(examiner).note}</p>}
      <p className="exhibit-bio">{examiner.bio}</p>
      <p className="exhibit-lesson"><b>Lesson:</b> {examiner.lesson}</p>
      {state !== "sealed" && <details className="exhibit-objectives"><summary>Optional practice goals</summary>
        <ul>{examiner.objectives.map((goal) => <li key={goal.id}>{goal.label}</li>)}</ul>
        <p>Win the fight to pass the exam.</p>
      </details>}
      {examinerNotes(examiner).guide && <p className="exhibit-guide">{examinerNotes(examiner).guide}</p>}
      <blockquote className="exhibit-intro">{examiner.intro}</blockquote>
      {/* The facts sit above the pinned box, so on a phone only the button rides above the thumb bar (mobile audit reference-3). */}
      <p className="exhibit-facts">{examiner.hp} HP · {examiner.difficulty === "student" ? "Student opponent · Suited to a first fight" : "Certified opponent · Uses more card combinations"}{attempts ? ` · ${attempts} attempt${attempts === 1 ? "" : "s"}` : ""}</p>
      {actionInto ? createPortal(action, actionInto) : action}
      <StudyNotes examiner={examiner} edition={edition} studyProblem={studyProblem} />
    </div>
  </article>;
}

/** The examiner's recommended Kata Problems and the cards they use, in the exam's printing. */
function StudyNotes({ examiner, edition, studyProblem }: { examiner: Examiner; edition: Edition; studyProblem?: string }) {
  const solved = readKataProgress();
  const practice = practiceFor(examiner, edition);
  const techniques = techniquesFor(examiner, edition);
  // Phones fold the study notes behind one row, so an exhibit is the examiner and the exam (mobile audit reference-5).
  const phone = useMediaQuery("(max-width: 760px), (max-height: 500px) and (orientation: landscape)");
  const notesDisclosure = useRef<HTMLDetailsElement>(null);
  const practiceButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!studyProblem) return;
    const frame = window.requestAnimationFrame(() => {
      if (!practiceButton.current) return;
      if (notesDisclosure.current) notesDisclosure.current.open = true;
      practiceButton.current.scrollIntoView({ block: "center", behavior: "instant" });
      practiceButton.current.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [studyProblem, phone]);
  const notes = <>
    <div className="exhibit-practice">
      <h3>Recommended practice <small>· Kata Problems</small></h3>
      <ul>{practice.map((problem) => <li key={problem.id}><button type="button" ref={problem.id === studyProblem ? practiceButton : undefined} onClick={() => launchKata(problem, serializeRoute({ page: "fundamentals", study: { examinerId: examiner.id, problemId: problem.id } }))}><span>{solved[problem.id]?.solvedAt ? "✓" : `#${problem.number}`}</span>{problem.title}</button></li>)}</ul>
    </div>
    {techniques.length > 0 && <div className="exhibit-techniques">
      <h3>Techniques to study <small>· cards</small></h3>
      <ul>{techniques.map((card) => <li key={card.catalogId}><a href={serializeRoute({ page: "cards", cardId: card.catalogId })}>{card.name}</a></li>)}</ul>
    </div>}
  </>;
  if (!phone) return notes;
  return <details className="exhibit-study" ref={notesDisclosure}>
    <summary>Study notes <small>{practice[0] ? `Start with ${practice[0].title}` : "Card reference"}</small></summary>
    {notes}
  </details>;
}

/** The last page: sealed until all four exams are passed, then the certification and where the binder points next. */
function Certificate({ progress }: { progress: FundamentalsProgress }) {
  // The Card Library opens at a Clearance Level of its own: a new recruit can pass the exams before it does.
  const libraryOpensAt = useOpensAt({ page: "cards" });
  const state = exhibitState(progress, CERTIFICATE_PAGE);
  const { finale } = FUNDAMENTALS;
  return <article className={`exhibit-certificate paper-stack is-${state}`} aria-labelledby="fundamentals-certificate-title">
    <span className="tape-strip exhibit-tape" aria-hidden="true" />
    {state === "passed" && <span className="exhibit-stamp is-certified" aria-hidden="true">Certified</span>}
    <p className="exhibit-label"><b>Certificate</b><span>Closes the file</span><span className="exhibit-status">{state === "passed" ? "Filed" : sealedUntil(CERTIFICATE_PAGE)}</span></p>
    <h2 id="fundamentals-certificate-title">Certified Recruit</h2>
    {state === "passed" ? <>
      <p>{finale.narration}</p>
      <p><b>{finale.certification}</b> {finale.next}</p>
      <div className="certificate-next">
        <button type="button" className="button primary" onClick={() => navigate({ page: "campaigns", story: {} })}>Begin Story Mode <span aria-hidden="true">→</span></button>
        {libraryOpensAt === null ? <button type="button" className="button ghost" onClick={() => navigate({ page: "cards" })}>Visit the Library</button> : <LockedEntry level={libraryOpensAt}>The Library</LockedEntry>}
      </div>
    </> : <p>Pass all four exhibits and the Department files this certificate with the title Certified Recruit. The exams are recommended, never required.</p>}
    <ol className="certificate-index" aria-label="The exhibits">{EXAMINERS.map((examiner, index) => {
      const exhibit = exhibitState(progress, index);
      return <li key={examiner.id} className={`is-${exhibit}`}><b>{exhibitLetter(index)}</b><span>{examiner.name}</span><small>{exhibitStatus(exhibit, index, progress.passed[examiner.id])}</small></li>;
    })}</ol>
  </article>;
}

/**
 * The hero's intro: when exams pay Merit, and whether the Kata Problems are open yet (app/learn/fundamentals-intro.ts).
 * A plain intro, not HeroIntro: phones clamp an intro that has a "How it works" toggle to one line, and the rounds an
 * exam needs to pay (P2-04) must be read before the exam, so the whole line shows.
 */
function IntroLine() {
  const kata = useModeAccess().forMode("kata");
  return <p className="page-hero-intro">{fundamentalsIntro({ rounds: economy.packs.earnRules.eligibility.minimumCompletedRounds, kataLevel: kata?.level ?? null, kataOpen: kata?.open ?? true })}</p>;
}

/** The picker's note under a fighter's name: the recommended pick and the Defense the exams test. */
const examNote = (card: { stats?: Record<string, string | number> }, recommended: boolean) =>
  [recommended && "Recommended", card.stats?.DEF && `DEF ${card.stats.DEF}`].filter(Boolean).join(" · ") || undefined;

export default function FundamentalsPage({ study }: { study?: FundamentalsStudy }) {
  const progress = useMemo(readFundamentals, []);
  const exams = useMemo(examRoster, []);
  const { roster, recommended } = exams;
  const [fighterId, setFighterId] = useState(() => examFighterId(exams));
  const chooseFighter = (id: string) => { setFighterId(id); rememberExamFighter(id); };
  const pickerRoster = useMemo(() => roster.map((card) => pickerFighter(card, examNote(card, card === recommended))), [roster, recommended]);
  // The printing the exams are dealt in decides which Kata set and Card Library tab the examiners point to.
  const edition = matchEdition("exam");
  // A pass since the file was last open turns it from that exhibit to the next page; otherwise it opens on the next exam.
  const studyPage = FILE_PAGES.find((id) => id === study?.examinerId);
  const [shift] = useState(() => studyPage ? null : fileShift(progress, readSeenPassed()));
  useEffect(() => rememberSeenPassed(progress), [progress]);
  const [page, setPage] = useState(() => studyPage ?? FILE_PAGES[shift ? shift.from : openingPage(progress)]);
  useEffect(() => { if (studyPage) setPage(studyPage); }, [studyPage]);
  const { advance, cancel } = useShiftAfterPass(shift);
  usePortraitsPreloaded();
  const at = FILE_PAGES.indexOf(page);
  // On a phone screen an exhibit's exam button is the screen's action row; the certificate has no exam, so no row.
  const screen = usePfScreen();
  const [actionRow, setActionRow] = useState<HTMLDivElement | null>(null);
  const turn = (next: string) => { cancel(); setPage(next); };

  // A study link is its own history entry on a mounted page: a fresh screen, so Back finds each entry's own scroll.
  return <main className="page-shell shell fundamentals-page" aria-labelledby="fundamentals-title"><PfScreen key={study ? `${study.examinerId}/${study.problemId}` : ""} action={screen && at !== CERTIFICATE_PAGE ? <div ref={setActionRow} /> : undefined}>
    <header className="page-hero">
      <div>
        <span className="eyebrow">Train · the four introductory encounters</span>
        <h1 id="fundamentals-title">{FUNDAMENTALS.title}</h1>
        <IntroLine />
      </div>
      <div className="page-hero-tally"><b>{passedCount(progress)}</b><span>of {EXAMINERS.length} exams passed</span></div>
    </header>
    <FighterPickerChip className="exam-fighter" label="Taking the exams as" eyebrow={FUNDAMENTALS.title} fighters={pickerRoster} value={fighterId} onChange={chooseFighter} />
    <PageTabs id={FILE_ID} label="The Fundamentals case file" className="exam-file" tabs={fileTabs(progress)} value={page} onChange={turn} advance={advance}>
      {at === CERTIFICATE_PAGE
        ? <Certificate progress={progress} />
        : <Exhibit examiner={EXAMINERS[at]} index={at} progress={progress} fighterId={fighterId} edition={edition} justPassed={shift?.from === at} studyProblem={page === studyPage ? study?.problemId : undefined} actionInto={screen ? actionRow : null} />}
    </PageTabs>
    <PracticeShelf />
  </PfScreen></main>;
}

/**
 * The practice shelf: Kata Problems lives inside The Fundamentals (modes 13 -> 11, M2). It keeps its own Clearance Level,
 * so a closed shelf says when it opens instead of linking to a locked page.
 */
function PracticeShelf() {
  const kata = useModeAccess().forMode("kata");
  if (!kata) return null;
  return <section className="fundamentals-practice paper-stack" aria-labelledby="fundamentals-practice-title">
    <span className="eyebrow">Practice shelf</span>
    <h2 id="fundamentals-practice-title">Kata Problems</h2>
    <p>Short puzzles on the real engine: find the knockout in one turn. They pay card backs and titles.</p>
    {kata.open
      ? <a className="button ghost" href={serializeRoute({ page: "kata" })}>Open the practice shelf</a>
      : <LockedEntry level={kata.level}>Open the practice shelf</LockedEntry>}
  </section>;
}
