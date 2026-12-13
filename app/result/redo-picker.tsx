// Redo the Meeting's sheet on the match result (app/result/redo.ts): pick the moment to take over again. Sensei's notes
// first (each note's `at` is its decision), then the start of each round. Every choice opens the mat as practice.
import { useMemo } from "react";
import { buildFrames } from "../replay/replay-frames.ts";
import { senseiReview } from "../learn/sensei-review.ts";
import type { SavedSession } from "../mat/engine-session.ts";
import { launchRedo } from "./redo-launch.ts";
import { roundStarts } from "./redo.ts";
import "./redo.css";

export function RedoPicker({ saved, human }: { saved: SavedSession; human: number }) {
  const frames = useMemo(() => buildFrames(saved)?.frames ?? null, [saved]);
  const review = useMemo(() => senseiReview(saved, human), [saved, human]);
  if (!frames) return <p className="redo-note">This match no longer replays under the current rules, so it cannot be redone.</p>;
  const last = frames.length - 1;
  const roundOf = (at: number) => frames[Math.min(at, last)]?.round ?? 1;
  const moments = [...review.notes, ...(review.praise ? [review.praise] : [])].filter((note) => note.at < last);
  const rounds = roundStarts(frames.slice(0, last).map((frame) => frame.round));
  const go = (at: number) => launchRedo(saved, at, roundOf(at));
  return <div className="redo-picker">
    <p className="redo-note">Pick a moment and play on from there. Everything before it stays as it was; the draws are the same. A redo is practice: it pays nothing and changes no record, stamp or run.</p>
    {moments.length > 0 && <section aria-labelledby="redo-moments-title">
      <h3 id="redo-moments-title">Sensei's moments</h3>
      <ol className="redo-list">{moments.map((note) => <li key={`${note.kind}-${note.at}`}>
        <button type="button" className="redo-choice" onClick={() => go(note.at)}><b>{note.title}</b><span>Round {roundOf(note.at)} · Try this moment again</span></button>
      </li>)}</ol>
    </section>}
    <section aria-labelledby="redo-rounds-title">
      <h3 id="redo-rounds-title">From the start of a round</h3>
      <ol className="redo-rounds">{rounds.map(({ round, at }) => <li key={round}>
        <button type="button" className="redo-choice is-round" onClick={() => go(at)} aria-label={`Redo from the start of round ${round}`}><b>Round {round}</b></button>
      </li>)}</ol>
    </section>
  </div>;
}
