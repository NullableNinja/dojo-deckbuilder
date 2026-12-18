// A Kata Problem on the real mat: a goal strip with Steve's HP, a hint, a reset, and a sheet when the problem is
// solved (the lesson, any reward it unlocked, then the next problem) or when your Yell ends without a knockout
// (try again, or see a winning line from the solver). A problem belongs to its set: the next problem comes from the same set, and "All problems" returns to that set's tab.
import { useEffect, useMemo, useRef, useState } from "react";
import { QuickDuelTable } from "../mat/match-table";
import { KATA_PROBLEMS, kataProblemById, kataSet, nextOpenProblem, problemStatus, solveProblem, startProblem, type KataProblem } from "./kata-problems.ts";
import { readKataProgress, recordAttempt, tallyKata } from "./kata-progress.ts";
import { countsAsClean } from "../play/care-package.ts";
import { KATA_REWARDS, SLOT_NAME, isUnlocked, type Cosmetic, type Slot } from "../collection/cosmetics";
import { CosmeticSwatch } from "../collection/wardrobe";
import type { EngineSession } from "../mat/engine-session.ts";
import { launchKata } from "./kata-launch.ts";
import { navigate, parseRoute } from "../shell/routing";
import { playFoley } from "../ui/paper-foley";
import { useModalDialog } from "../ui/modal-dialog";
import { useSheetTabTrap } from "../mat/sheet-tab-trap";
import "./kata.css";

const stars = (count: number) => "★".repeat(count) + "☆".repeat(3 - count);

export default function KataMat({ problemId, from, guided, motion }: { problemId: string; from?: string; guided: boolean; motion: "full" | "reduced" | "off" }) {
  const problem = kataProblemById(problemId) ?? KATA_PROBLEMS[0];
  const origin = from ? parseRoute(from) : null;
  const study = origin?.page === "fundamentals" && origin.study ? origin : null;
  const training = origin?.page === "learn" && origin.examiner ? origin : null;
  const form = kataSet(problem.edition).forms.find((entry) => entry.problems.includes(problem));
  const exitPractice = () => navigate(study ?? training ?? { page: "kata", edition: problem.edition, tab: form ? `form-${form.number}` : undefined, problem: problem.id });
  const exitLabel = study ? "Back to Study notes" : training ? "Back to training" : "All problems";
  const [attempt, setAttempt] = useState(0);
  const session = useMemo(() => startProblem(problem), [problem, attempt]);
  const [status, setStatus] = useState(problemStatus(session));
  const resultDialog = useRef<HTMLDialogElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  const finished = status !== "solving";
  useModalDialog(resultDialog, finished);
  useSheetTabTrap(resultDialog, finished);
  useEffect(() => {
    if (attempt > 0) resetButton.current?.focus({ preventScroll: true });
  }, [attempt]);
  const [hint, setHint] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  // Once the hint has been shown for this problem, a solve is no longer clean (even after hiding it again).
  const [hinted, setHinted] = useState(false);
  const [cleanSolve, setCleanSolve] = useState(false);
  const [solution, setSolution] = useState<string[] | null>(null);
  const [unlocked, setUnlocked] = useState<{ slot: Slot; item: Cosmetic }[]>([]);
  const [progress, setProgress] = useState(readKataProgress);
  const reset = () => { setAttempt((value) => value + 1); setStatus("solving"); setHint(false); setCleanSolve(false); setSolution(null); setUnlocked([]); };
  const afterMove = (current: EngineSession) => {
    const next = problemStatus(current);
    if (next !== status && next !== "solving") {
      const before = tallyKata(progress);
      // A hint or an assist (a Care Package; Kata tables never deal one) means the solve is not clean.
      const after = recordAttempt(problem.id, next === "solved", hinted || !countsAsClean(current.setup));
      setCleanSolve(Boolean(after[problem.id]?.clean) && !progress[problem.id]?.solvedAt);
      setProgress(after);
      setUnlocked(KATA_REWARDS.filter(({ item }) => !isUnlocked(item, 0, before) && isUnlocked(item, 0, tallyKata(after))));
      playFoley(next === "solved" ? "fanfare" : "defeat");
    }
    setStatus(next);
  };
  const solvedHere = (id: string) => Boolean(progress[id]?.solvedAt);
  const nextProblem = nextOpenProblem(problem, solvedHere);
  const opponent = session.game.players[1];
  const playerAttacked = session.game.events.some((event) => event.type === "attack" && event.attacker === 0);
  const objective = `Knock out ${opponent.character.name} before your Yell ends. ${opponent.hp} HP left.`;
  // On the phone mat the goal is one row (title and stars as a toggle, then the actions), so the arena keeps its height;
  // the objective opens under the toggle and is always in the panel's name for screen readers (app/learn/kata.css).
  const briefing = <aside className={`kata-goal${goalOpen ? " is-open" : ""}`} aria-label={`Kata Problem ${problem.number}: ${problem.title}. ${objective}`}>
      <span className="kata-goal-number">No. {problem.number}</span>
      <div><b className="kata-goal-title">{problem.title}</b><button type="button" className="kata-goal-toggle" aria-expanded={goalOpen} onClick={() => setGoalOpen((open) => !open)}><b>{problem.title}</b> <span aria-hidden="true">{stars(problem.difficulty)}</span><i aria-hidden="true">{goalOpen ? "▾" : "▸"}</i></button>
        <span className="kata-goal-objective">{objective} <span aria-label={`Difficulty ${problem.difficulty} of 3`}>{stars(problem.difficulty)}</span><small className="kata-goal-assist"> A hint counts as an assisted solve.</small></span>{hint && <em>{problem.hint}</em>}</div>
      <div className="kata-goal-actions"><button type="button" onClick={() => { setHint((value) => !value); setHinted(true); }} aria-pressed={hint} aria-label={hinted ? "Hint already used" : "Show hint. This counts as an assisted solve."}>Hint <small>{hinted ? "Used" : "Assisted"}</small></button><button ref={resetButton} type="button" aria-label="Restart attempt" onClick={reset}>Restart</button><button type="button" onClick={exitPractice} aria-label={exitLabel}>{study ? "Notes" : "Problems"}</button></div>
    </aside>;
  return <>
    <QuickDuelTable key={attempt} session={session} sessionKey={attempt} agentName="You" guided={guided} motion={motion} resultless briefing={briefing}
      onSave={afterMove} onExit={exitPractice} onRematch={reset} />
    <dialog ref={resultDialog} className="kata-sheet" aria-modal="true" aria-labelledby="kata-sheet-title" aria-describedby="kata-sheet-summary" onCancel={(event) => event.preventDefault()}>
      {finished && <div className={`kata-sheet-card is-${status}`}>
        <span className="kata-stamp" aria-hidden="true">{status === "solved" ? cleanSolve ? "CLEAN" : "SOLVED" : "NOT YET"}</span>
        <span className="eyebrow">Kata Problem No. {problem.number}</span>
        <h2 id="kata-sheet-title">{status === "solved" ? `${problem.title}: ${cleanSolve ? "solved clean" : "solved"}` : "Your Yell ended without the knockout"}</h2>
        <p id="kata-sheet-summary">{status === "solved" ? problem.lesson : `${opponent.character.name} has ${opponent.hp} HP left. ${playerAttacked ? "Try a different order to finish the knockout." : "Try attacking before you end Yell."}`}</p>
        {status === "solved" && unlocked.length > 0 && <ul className="kata-unlocks" aria-label="Unlocked">{unlocked.map(({ slot, item }) => <li key={item.id}><CosmeticSwatch slot={slot} item={item} /><span><small>Unlocked · {SLOT_NAME[slot]}</small><b>{item.name}</b></span></li>)}</ul>}
        {status === "failed" && solution && <ol className="kata-solution" aria-label="One winning line">{solution.map((step, index) => <li key={index}>{step}</li>)}</ol>}
        <div className="kata-sheet-actions">
          {status === "solved" && nextProblem && <button type="button" className="button primary" onClick={() => launchKata(nextProblem, from)}>Next problem: {nextProblem.title}</button>}
          {status === "solved" && !nextProblem && <button type="button" className="button primary" onClick={exitPractice}>{exitLabel}</button>}
          {status === "solved" && unlocked.length > 0 && <button type="button" className="button ghost" onClick={() => navigate({ page: "collection" })}>Wear it in the Wardrobe</button>}
          {status === "failed" && <button type="button" className="button primary" onClick={reset}>Try again</button>}
          {status === "failed" && !solution && <button type="button" className="button ghost" onClick={() => setSolution(solveProblem(problem).winning[0] ?? [])}>Show a winning line</button>}
          {(status === "failed" || nextProblem) && <button type="button" className="button ghost" onClick={exitPractice}>{exitLabel}</button>}
        </div>
      </div>}
    </dialog>
  </>;
}

export type { KataProblem };
