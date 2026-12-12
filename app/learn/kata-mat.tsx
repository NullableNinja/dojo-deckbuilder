// A Kata Problem on the real mat: a goal strip with Steve's HP, a hint, a reset, and a sheet when the problem is
// solved (the lesson, any reward it unlocked, then the next problem) or when your Yell ends without a knockout
// (try again, or see a winning line from the solver). A problem belongs to its set: the next problem comes from the same set, and "All problems" returns to that set's tab.
import { useMemo, useState } from "react";
import { QuickDuelTable } from "../mat/match-table";
import { KATA_PROBLEMS, kataProblemById, nextOpenProblem, problemStatus, solveProblem, startProblem, type KataProblem } from "./kata-problems.ts";
import { readKataProgress, recordAttempt, tallyKata } from "./kata-progress.ts";
import { countsAsClean } from "../play/care-package.ts";
import { KATA_REWARDS, SLOT_NAME, isUnlocked, type Cosmetic, type Slot } from "../collection/cosmetics";
import { CosmeticSwatch } from "../collection/wardrobe";
import type { EngineSession } from "../mat/engine-session.ts";
import { launchKata } from "./kata-launch.ts";
import { navigate } from "../shell/routing";
import { playFoley } from "../ui/paper-foley";
import "./kata.css";

const stars = (count: number) => "★".repeat(count) + "☆".repeat(3 - count);

export default function KataMat({ problemId, guided, motion }: { problemId: string; guided: boolean; motion: "full" | "reduced" | "off" }) {
  const problem = kataProblemById(problemId) ?? KATA_PROBLEMS[0];
  const allProblems = () => navigate({ page: "kata", edition: problem.edition });
  const [attempt, setAttempt] = useState(0);
  const session = useMemo(() => startProblem(problem), [problem, attempt]);
  const [status, setStatus] = useState(problemStatus(session));
  const [hint, setHint] = useState(false);
  // Once the hint has been shown for this problem, a solve is no longer clean (even after hiding it again).
  const [hinted, setHinted] = useState(false);
  const [solution, setSolution] = useState<string[] | null>(null);
  const [unlocked, setUnlocked] = useState<{ slot: Slot; item: Cosmetic }[]>([]);
  const [progress, setProgress] = useState(readKataProgress);
  const reset = () => { setAttempt((value) => value + 1); setStatus("solving"); setSolution(null); setUnlocked([]); };
  const afterMove = (current: EngineSession) => {
    const next = problemStatus(current);
    if (next !== status && next !== "solving") {
      const before = tallyKata(progress);
      // A hint or an assist (a Care Package; Kata tables never deal one) means the solve is not clean.
      const after = recordAttempt(problem.id, next === "solved", hinted || !countsAsClean(current.setup));
      setProgress(after);
      setUnlocked(KATA_REWARDS.filter(({ item }) => !isUnlocked(item, 0, before) && isUnlocked(item, 0, tallyKata(after))));
      playFoley(next === "solved" ? "fanfare" : "defeat");
    }
    setStatus(next);
  };
  const solvedHere = (id: string) => Boolean(progress[id]?.solvedAt);
  const nextProblem = nextOpenProblem(problem, solvedHere);
  const clean = Boolean(progress[problem.id]?.clean);
  const target = problem.position.seats?.[1]?.hp ?? 0;
  const briefing = <aside className="kata-goal" aria-label={`Kata Problem ${problem.number}: ${problem.title}`}>
      <span className="kata-goal-number">No. {problem.number}</span>
      <div><b>{problem.title}</b><span>Knock out {session.game.players[1].character.name} ({session.game.players[1].hp} of {target} HP left) before your Yell ends. <span aria-label={`Difficulty ${problem.difficulty} of 3`}>{stars(problem.difficulty)}</span></span>{hint && <em>{problem.hint}</em>}</div>
      <div className="kata-goal-actions"><button type="button" onClick={() => { setHint((value) => !value); setHinted(true); }} aria-pressed={hint}>Hint</button><button type="button" onClick={reset}>Reset</button><button type="button" onClick={allProblems}>All problems</button></div>
    </aside>;
  return <>
    <QuickDuelTable key={attempt} session={session} sessionKey={attempt} agentName="You" guided={guided} motion={motion} resultless briefing={briefing}
      onSave={afterMove} onExit={allProblems} onRematch={reset} />
    {status !== "solving" && <div className="kata-sheet" role="dialog" aria-modal="true" aria-labelledby="kata-sheet-title">
      <div className={`kata-sheet-card is-${status}`}>
        <span className="kata-stamp" aria-hidden="true">{status === "solved" ? clean ? "CLEAN" : "SOLVED" : "NOT YET"}</span>
        <span className="eyebrow">Kata Problem No. {problem.number}</span>
        <h2 id="kata-sheet-title">{status === "solved" ? `${problem.title}: solved` : "Your Yell ended without the knockout"}</h2>
        <p>{status === "solved" ? problem.lesson : "Reset and try another order. The hint points at what matters."}</p>
        {status === "solved" && unlocked.length > 0 && <ul className="kata-unlocks" aria-label="Unlocked">{unlocked.map(({ slot, item }) => <li key={item.id}><CosmeticSwatch slot={slot} item={item} /><span><small>Unlocked · {SLOT_NAME[slot]}</small><b>{item.name}</b></span></li>)}</ul>}
        {status === "failed" && solution && <ol className="kata-solution" aria-label="One winning line">{solution.map((step, index) => <li key={index}>{step}</li>)}</ol>}
        <div className="kata-sheet-actions">
          {status === "solved" && nextProblem && <button type="button" className="button primary" autoFocus onClick={() => launchKata(nextProblem)}>Next problem: {nextProblem.title}</button>}
          {status === "solved" && !nextProblem && <button type="button" className="button primary" autoFocus onClick={allProblems}>All problems</button>}
          {status === "solved" && unlocked.length > 0 && <button type="button" className="button ghost" onClick={() => navigate({ page: "collection" })}>Wear it in the Wardrobe</button>}
          {status === "failed" && <button type="button" className="button primary" autoFocus onClick={reset}>Try again</button>}
          {status === "failed" && !solution && <button type="button" className="button ghost" onClick={() => setSolution(solveProblem(problem).winning[0] ?? [])}>Show a winning line</button>}
          {(status === "failed" || nextProblem) && <button type="button" className="button ghost" onClick={allProblems}>All problems</button>}
        </div>
      </div>
    </div>}
  </>;
}

export type { KataProblem };
