// The deck riffle (docs/deck-shuffle.md): when the engine reports a seat's deck shuffled mid-match (a refill from the
// discard pile, or a card's shuffle), that seat's draw pile riffles: two paper half-stacks split and fan back together.
// Your own pile riffles full size; an opponent's is a smaller riffle on their side. With reduced motion nothing moves:
// a brief "Shuffled" stamp says it instead. A polite live region names whose deck and how many cards. The opening
// deal is never shown (the table is not on screen yet). Presentation only; the engine decides when a deck is shuffled.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { freshShuffles, shuffleAnnouncement, type LogEvent, type ShownShuffle } from "./deck-shuffle-events.ts";
import "./deck-shuffle.css";

/** How long the riffle plays, and how long the reduced-motion stamp stays. */
const RIFFLE_MS = 640;
const STAMP_MS = 1500;
const SLIVERS = 6;

/**
 * The shuffles that arrived in the newest batch while this component was on screen, held for `ms`. Events already in
 * the log when it mounts (the opening deal, a resumed save) are never replayed; a new log (a rematch) starts fresh.
 */
function useArrivingShuffles(events: readonly LogEvent[], seat: number | null, ms: number): readonly ShownShuffle[] {
  const seen = useRef({ log: events, length: events.length });
  const [shown, setShown] = useState<readonly ShownShuffle[]>([]);
  const length = events.length;
  useEffect(() => {
    const last = seen.current;
    seen.current = { log: events, length };
    if (last.log !== events || length < last.length) return;
    const fresh = freshShuffles(events, last.length, seat);
    if (fresh.length) setShown(fresh);
  }, [events, length, seat]);
  useEffect(() => {
    if (!shown.length) return;
    const timer = window.setTimeout(() => setShown((current) => current === shown ? [] : current), ms);
    return () => window.clearTimeout(timer);
  }, [shown, ms]);
  return shown;
}

/**
 * The riffle over one seat's draw pile. Place it inside the pile's own box (it positions itself above that box).
 * `size`: "full" for your pile, "small" for an opponent's.
 */
export function DeckRiffle({ events, seat, size = "full", still }: { events: readonly LogEvent[]; seat: number; size?: "full" | "small"; still: boolean }) {
  const shown = useArrivingShuffles(events, seat, still ? STAMP_MS : RIFFLE_MS + 260).at(-1);
  if (!shown) return null;
  return <span key={shown.at} className={`deck-riffle deck-riffle--${size}${still ? " is-still" : ""}`} aria-hidden="true" style={{ "--riffle-ms": `${RIFFLE_MS}ms` } as CSSProperties}>
    {!still && <span className="deck-riffle-cards">{Array.from({ length: SLIVERS }, (_, index) => <i key={index} style={{ "--i": index, "--side": index % 2 ? 1 : -1 } as CSSProperties} />)}</span>}
    <b className="deck-riffle-stamp">Shuffled</b>
  </span>;
}

/** One polite live region for the whole mat: whose deck was shuffled and how many cards it now holds. */
export function ShuffleAnnouncer({ events, human, name }: { events: readonly LogEvent[]; human: number; name: (seat: number) => string }) {
  const shown = useArrivingShuffles(events, null, 4000);
  return <p className="sr-only" role="status" aria-live="polite">{shown.length ? shuffleAnnouncement(shown, human, name) : ""}</p>;
}
