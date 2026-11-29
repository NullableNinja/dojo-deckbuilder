// Sensei's Review on the result and in the replay viewer: up to three notes on the decisions that cost the
// most, one moment worth framing, and (in a replay) a button to jump to each moment.
import { useMemo } from "react";
import { fighterIllustrationUrl } from "./card-art";
import { clashCardByCatalogId } from "./clash-engine.ts";
import { senseiReview } from "./sensei-review.ts";
import type { SavedSession } from "./engine-session.ts";
import "./sensei-review.css";

const SENSEI_ART = fighterIllustrationUrl({ name: "Sensei Ducktape", catalogId: "" });
const names = { card: (catalogId: string) => clashCardByCatalogId(catalogId)?.name ?? "your Attack" };

export function SenseiReviewPanel({ saved, onJump }: { saved: SavedSession; onJump?: (at: number) => void }) {
  const review = useMemo(() => senseiReview(saved, saved.setup.humanSeats[0] ?? 0, names), [saved]);
  if (!review.notes.length && !review.praise) return null;
  return <section className="sensei-review" aria-labelledby="sensei-review-title">
    <header>
      {SENSEI_ART && <img src={SENSEI_ART} alt="" />}
      <div><span className="eyebrow">Sensei's Review</span><h3 id="sensei-review-title">{["Nothing to correct. Suspicious.", "One thing to file away", "Two things to file away", "Three things to file away"][review.notes.length]}</h3><p>Sensei Ducktape watched the tape. These are the moments that cost you the most, measured by the engine against what your hand allowed.</p></div>
    </header>
    <ol>
      {review.notes.map((note) => <li key={`${note.kind}-${note.at}`} className={`sensei-note is-${note.kind}`}>
        <b>{note.title}</b><span>{note.text}</span>
        {onJump && <button type="button" className="button ghost" onClick={() => onJump(note.at)}>Watch this moment</button>}
      </li>)}
      {review.praise && <li className="sensei-note is-praise"><b>{review.praise.title}</b><span>{review.praise.text}</span>{onJump && <button type="button" className="button ghost" onClick={() => onJump(review.praise!.at)}>Watch it again</button>}</li>}
    </ol>
  </section>;
}
