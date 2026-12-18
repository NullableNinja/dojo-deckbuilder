// Sensei's Review on the result and in the replay viewer: up to three notes on the decisions that cost the
// most, one moment worth framing, and (in a replay) a button to jump to each moment. `onRedo` (Redo the Meeting,
// app/result/redo.ts) adds "Try this moment again": a note's `at` is the decision index the redo is cut at.
import { useMemo } from "react";
import { fighterIllustrationUrl } from "../cards/card-art";
import { senseiReview } from "./sensei-review.ts";
import type { SavedSession } from "../mat/engine-session.ts";
import "./sensei-review.css";

const SENSEI_ART = fighterIllustrationUrl({ name: "Sensei Ducktape", catalogId: "" });

export function SenseiReviewPanel({ saved, onJump, onRedo, move }: { saved: SavedSession; onJump?: (at: number) => void; onRedo?: (at: number) => void; move?: number }) {
  const review = useMemo(() => senseiReview(saved, saved.setup.humanSeats[0] ?? 0), [saved]);
  if (!review.notes.length && !review.praise) return move === undefined ? null : <p>Sensei didn’t flag any moves in this match. You can still pick a move to practice.</p>;
  const hasNote = review.notes.some(({ at }) => at === move) || review.praise?.at === move;
  return <section className="sensei-review" aria-labelledby="sensei-review-title">
    <header>
      {SENSEI_ART && <img src={SENSEI_ART} alt="" />}
      <div><span className="eyebrow">Sensei's Review</span><h3 id="sensei-review-title">{["Nothing to correct. Suspicious.", "One thing to file away", "Two things to file away", "Three things to file away"][review.notes.length]}</h3>{move === undefined
        ? <p>Sensei Ducktape watched the tape. These are the moments that cost you the most, measured by the engine against what your hand allowed.</p>
        : <p>{hasNote ? `Move ${move} has a note below.` : `Sensei flagged other moves in this bout. You’re on move ${move}.`}</p>}</div>
    </header>
    <ol>
      {review.notes.map((note) => <li key={`${note.kind}-${note.at}`} className={`sensei-note is-${note.kind}`}>
        <b>{note.title}</b><span>{note.text}</span>
        {(onJump || onRedo) && <span className="sensei-note-actions">
          {onJump && <button type="button" className="button ghost" aria-current={note.at === move ? "step" : undefined} onClick={() => onJump(note.at)}>Go to move {note.at}</button>}
          {onRedo && <button type="button" className="button ghost" onClick={() => onRedo(note.at)}>Try this moment again</button>}
        </span>}
      </li>)}
      {review.praise && <li className="sensei-note is-praise"><b>{review.praise.title}</b><span>{review.praise.text}</span>{(onJump || onRedo) && <span className="sensei-note-actions">{onJump && <button type="button" className="button ghost" aria-current={review.praise.at === move ? "step" : undefined} onClick={() => onJump(review.praise!.at)}>Go to move {review.praise.at}</button>}{onRedo && <button type="button" className="button ghost" onClick={() => onRedo(review.praise!.at)}>Try this moment again</button>}</span>}</li>}
    </ol>
  </section>;
}
