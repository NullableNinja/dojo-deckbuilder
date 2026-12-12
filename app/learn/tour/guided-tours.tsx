// Where guided tours are offered (docs/spotlight-tutorial-plan.md §3.5 and §5.3): Settings → Play → Guided tours ("Show
// me again", one row per tour file), the one-time "First match?" sheet on the Play page for a player who has never seen
// the first-match tour and has not done Orientation Day, and a surface's own one-time offer (the Forge's first visit).
import { useEffect, useRef, useState } from "react";
import { useModalDialog } from "../../ui/modal-dialog";
import { useModeAccess } from "../../play/mode-gate";
import { orientationStatus } from "../orientation-launch.ts";
import { fileTour, readTours, tourEntry, type TourEntry } from "./tour-progress.ts";
import { offerHeld, releaseOffer } from "./offer-hold.ts";
import { TOUR_MODES, TOUR_STARTERS } from "./tour-starters.ts";
import { FIRST_MATCH_TOUR, TOURS } from "./tours.ts";
import type { Tour } from "./tour-script.ts";
import "./guided-tours.css";

const STATUS_WORDS: Record<TourEntry["status"] | "unseen", string> = {
  unseen: "Not taken yet", "in-progress": "In progress", completed: "Completed", skipped: "Skipped", "offered-declined": "Not taken yet",
};

/** Settings → Play: every tour, where it stands, and "Show me again". */
export function GuidedToursSettings() {
  const [record] = useState(readTours);
  const modes = useModeAccess();
  return <section className="settings-section paper-stack" aria-labelledby="guided-tours-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Guided tours</span><h2 id="guided-tours-title">Show me again</h2><p>Step-by-step tours light up what to press and explain it as you go. Replay one any time; you can pause or skip it at every step.</p></div></div>
    {/* A tour in a mode the player has not opened yet is not listed: it arrives with its mode (decision 257, app/mode-reveal.tsx). */}
    <ul className="guided-tours">{TOURS.filter((tour) => !TOUR_MODES[tour.id] || modes.forMode(TOUR_MODES[tour.id])?.open !== false).map((tour) => {
      const start = TOUR_STARTERS[tour.id];
      return <li key={tour.id}>
        <div className="guided-tour-copy"><b>{tour.title}</b><small>{tour.summary}</small></div>
        <span className="guided-tour-status">{STATUS_WORDS[record[tour.id]?.status ?? "unseen"]}</span>
        {start && <button type="button" className="button ghost" onClick={start} aria-label={`Show me again: ${tour.title}`}>Show me again</button>}
      </li>;
    })}</ul>
  </section>;
}

/** Whether the Play page should ask "First match?": the tour was never offered and Orientation Day is not done. */
export const firstMatchOfferDue = () => !tourEntry(FIRST_MATCH_TOUR.id) && !orientationStatus().completed;

/** A one-time offer's words. */
type OfferWords = { eyebrow: string; title: string; text: string; accept: string; decline: string };

/**
 * A one-time offer as a small modal sheet: accept starts the tour, decline is remembered on this device
 * (offered-declined) and the sheet is not shown again. Escape declines.
 */
function OfferSheet({ id, words, onAccept, onDecline }: { id: string; words: OfferWords; onAccept: () => void; onDecline: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const accept = useRef<HTMLButtonElement>(null);
  useModalDialog(ref, true);
  useEffect(() => { accept.current?.focus(); }, []);
  return <dialog ref={ref} className="tour-offer" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} onCancel={(event) => { event.preventDefault(); onDecline(); }}>
    <div className="tour-offer__sheet">
      <span className="eyebrow">{words.eyebrow}</span>
      <h2 id={`${id}-title`}>{words.title}</h2>
      <p id={`${id}-text`}>{words.text}</p>
      <div className="tour-offer__actions">
        <button ref={accept} type="button" className="button primary" onClick={onAccept}>{words.accept}</button>
        <button type="button" className="button ghost" onClick={onDecline}>{words.decline}</button>
      </div>
    </div>
  </dialog>;
}

/**
 * The Play page's one-time offer. "Play normally" is remembered on this device; it is never asked again. A visit that
 * another page sent for its own match (app/learn/tour/offer-hold.ts) skips it without filing it, so it waits for the next one.
 */
export function FirstMatchOffer() {
  const [open, setOpen] = useState(() => firstMatchOfferDue() && !offerHeld(FIRST_MATCH_TOUR.id));
  useEffect(() => () => releaseOffer(FIRST_MATCH_TOUR.id), []);
  if (!open) return null;
  const words: OfferWords = {
    eyebrow: "First match?", title: "Take the 2-minute guided match", text: `${FIRST_MATCH_TOUR.summary} A trainer from The Fundamentals lights up what to press, one step at a time.`,
    accept: "Take the guided match", decline: "Play normally",
  };
  const decline = () => { fileTour(FIRST_MATCH_TOUR.id, { status: "offered-declined", version: FIRST_MATCH_TOUR.version }); setOpen(false); };
  return <OfferSheet id="first-match-offer" words={words} onDecline={decline} onAccept={() => { setOpen(false); TOUR_STARTERS[FIRST_MATCH_TOUR.id]?.(); }} />;
}

/**
 * A surface's one-time offer for its own tour (the Forge's first visit), in the words of the tour file's `offer` block.
 * It shows while the tour is unseen on this device; `onAccept` starts the tour where the player is.
 */
export function TourOffer({ tour, onAccept }: { tour: Tour; onAccept: () => void }) {
  const words = tour.extra.offer as OfferWords | undefined;
  const [open, setOpen] = useState(() => Boolean(words) && !tourEntry(tour.id));
  if (!open || !words) return null;
  const decline = () => { fileTour(tour.id, { status: "offered-declined", version: tour.version }); setOpen(false); };
  return <OfferSheet id={`${tour.id}-offer`} words={words} onDecline={decline} onAccept={() => { setOpen(false); onAccept(); }} />;
}
