// Kata Problems (#kata): the list of puzzles, each a position on the real engine with one goal, a difficulty
// and a stamp once solved on this device.
import { useState } from "react";
import { KATA_PROBLEMS, readKataProgress } from "./kata-problems.ts";
import { launchKata } from "./kata-launch.ts";
import "./kata.css";

const stars = (count: number) => "★".repeat(count) + "☆".repeat(3 - count);

export default function KataPage() {
  const [progress] = useState(readKataProgress);
  const solved = KATA_PROBLEMS.filter((problem) => progress[problem.id]?.solvedAt).length;
  return <main className="page-shell shell kata-page" aria-labelledby="kata-title">
    <header className="replay-hero"><div><span className="eyebrow">Department of Competitive Safety · practice forms</span><h1 id="kata-title">Kata Problems</h1><p>Short puzzles on the real engine. Each one drops you into the middle of a fight at the start of your Yell with one goal: the knockout, this turn. The defender's HP is exactly the most damage the position can deal, so only the best order wins.</p></div><div className="kata-tally"><b>{solved}</b><span>of {KATA_PROBLEMS.length} solved</span></div></header>
    <ol className="kata-list">{KATA_PROBLEMS.map((problem) => {
      const entry = progress[problem.id];
      return <li key={problem.id}><button type="button" onClick={() => launchKata(problem)} className={entry?.solvedAt ? "is-solved" : ""}>
        <span className="kata-list-number">No. {problem.number}</span>
        <b>{problem.title}</b>
        <span className="kata-list-brief">{problem.brief}</span>
        <span className="kata-list-meta"><span aria-label={`Difficulty ${problem.difficulty} of 3`}>{stars(problem.difficulty)}</span>{entry?.attempts ? ` · ${entry.attempts} ${entry.attempts === 1 ? "attempt" : "attempts"}` : ""}</span>
        {entry?.solvedAt && <span className="kata-list-stamp" aria-label="Solved">SOLVED</span>}
      </button></li>;
    })}</ol>
  </main>;
}
