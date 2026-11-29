// A Kata Problem on the real mat: a goal strip with Steve's HP, a hint, a reset, and a sheet when the problem is
// solved (the lesson, then the next problem) or when your Yell ends without a knockout (try again, or see a
// winning line from the solver).
import { useMemo, useState } from "react";
import { QuickDuelTable } from "./quick-duel-table";
import { KATA_PROBLEMS, problemStatus, recordAttempt, solveProblem, startProblem, type KataProblem } from "./kata-problems.ts";
import type { EngineSession } from "./engine-session.ts";
import { launchKata } from "./kata-launch.ts";
import { navigate } from "./routing";
import { playFoley } from "./paper-foley";
import "./kata.css";

const stars = (count: number) => "★".repeat(count) + "☆".repeat(3 - count);

export default function KataMat({ problemId, guided, motion }: { problemId: string; guided: boolean; motion: "full" | "reduced" | "off" }) {
  const problem = KATA_PROBLEMS.find((entry) => entry.id === problemId) ?? KATA_PROBLEMS[0];
  const [attempt, setAttempt] = useState(0);
  const session = useMemo(() => startProblem(problem), [problem, attempt]);
  const [status, setStatus] = useState(problemStatus(session));
  const [hint, setHint] = useState(false);
  const [solution, setSolution] = useState<string[] | null>(null);
  const reset = () => { setAttempt((value) => value + 1); setStatus("solving"); setSolution(null); };
  const afterMove = (current: EngineSession) => {
    const next = problemStatus(current);
    if (next !== status && next !== "solving") { recordAttempt(problem.id, next === "solved"); playFoley(next === "solved" ? "fanfare" : "defeat"); }
    setStatus(next);
  };
  const nextProblem = KATA_PROBLEMS.find((entry) => entry.number === problem.number + 1);
  const target = problem.position.seats?.[1]?.hp ?? 0;
  return <>
    <aside className="kata-goal" aria-label={`Kata Problem ${problem.number}: ${problem.title}`}>
      <span className="kata-goal-number">No. {problem.number}</span>
      <div><b>{problem.title}</b><span>Knock out {session.game.players[1].character.name} ({session.game.players[1].hp} of {target} HP left) before your Yell ends. <span aria-label={`Difficulty ${problem.difficulty} of 3`}>{stars(problem.difficulty)}</span></span>{hint && <em>{problem.hint}</em>}</div>
      <div className="kata-goal-actions"><button type="button" onClick={() => setHint((value) => !value)} aria-pressed={hint}>Hint</button><button type="button" onClick={reset}>Reset</button><button type="button" onClick={() => navigate({ page: "kata" })}>All problems</button></div>
    </aside>
    <QuickDuelTable key={attempt} session={session} sessionKey={attempt} agentName="You" guided={guided} motion={motion} resultless
      onSave={afterMove} onExit={() => navigate({ page: "kata" })} onRematch={reset} />
    {status !== "solving" && <div className="kata-sheet" role="dialog" aria-modal="true" aria-labelledby="kata-sheet-title">
      <div className={`kata-sheet-card is-${status}`}>
        <span className="kata-stamp" aria-hidden="true">{status === "solved" ? "SOLVED" : "NOT YET"}</span>
        <span className="eyebrow">Kata Problem No. {problem.number}</span>
        <h2 id="kata-sheet-title">{status === "solved" ? `${problem.title}: solved` : "Your Yell ended without the knockout"}</h2>
        <p>{status === "solved" ? problem.lesson : "Reset and try another order. The hint points at what matters."}</p>
        {status === "failed" && solution && <ol className="kata-solution" aria-label="One winning line">{solution.map((step, index) => <li key={index}>{step}</li>)}</ol>}
        <div className="kata-sheet-actions">
          {status === "solved" && nextProblem && <button type="button" className="button primary" autoFocus onClick={() => launchKata(nextProblem)}>Next problem: {nextProblem.title}</button>}
          {status === "solved" && !nextProblem && <button type="button" className="button primary" autoFocus onClick={() => navigate({ page: "kata" })}>All problems</button>}
          {status === "failed" && <button type="button" className="button primary" autoFocus onClick={reset}>Try again</button>}
          {status === "failed" && !solution && <button type="button" className="button ghost" onClick={() => setSolution(solveProblem(problem).winning[0] ?? [])}>Show a winning line</button>}
          <button type="button" className="button ghost" onClick={() => navigate({ page: "kata" })}>All problems</button>
        </div>
      </div>
    </div>}
  </>;
}

export type { KataProblem };
