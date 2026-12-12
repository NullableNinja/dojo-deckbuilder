// The page-wide series celebration (docs/collection-packs-plan.md, section 3.6), mounted once in the app shell. When a
// series completes outside a pack opening (the Card of the Day, a Story Mode prize), the same last beat plays over
// whatever page is open: the SERIES COMPLETE stamp, gold confetti and the reward certificates. A pack opening on screen
// holds it and shows its own; an imported save is recorded silently. Once per device (app/collection/series-celebration.ts).
import { useEffect, useRef, useState } from "react";
import { economy } from "../career/career";
import { completionOf, type SeriesCompletion } from "./pack-reveal";
import { PaperConfetti } from "../ui/paper-confetti";
import { playFoley } from "../ui/paper-foley";
import { prefersReducedMotion } from "../ui/paper-toast-context";
import { celebrationsHeld, claimCelebrations, markCelebrated, onCelebrationsReleased } from "./series-celebration";
import { completionAnnouncement, SeriesCertificates } from "./series-certificates";
import { useCareer } from "../career/use-career";
import "./series-celebration.css";
import { useShellHold } from "../shell/shell-busy-hooks";
import { LAYER, TopLayer } from "../shell/top-layer";

export function SeriesCelebrationHost() {
  const career = useCareer();
  const [queue, setQueue] = useState<SeriesCompletion[]>([]);
  const [released, setReleased] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => onCelebrationsReleased(() => setReleased((count) => count + 1)), []);

  useEffect(() => {
    const state = career.status === "career" ? career.state : null;
    if (!state) return;
    const complete = economy.seriesStatus(state).filter((series) => series.complete);
    if (career.changedBy === "import") { markCelebrated(complete.map((series) => series.id)); return; }
    // After this commit, so a pack opening mounted in the same update has taken its hold first.
    const timer = window.setTimeout(() => {
      if (celebrationsHeld()) return;
      const fresh = claimCelebrations(complete.map((series) => series.id));
      if (fresh.length) setQueue((current) => [...current, ...complete.filter((series) => fresh.includes(series.id)).map((series) => completionOf(series.id, series.rewards))]);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [career, released]);

  const current = queue[0];
  useShellHold("reveal", Boolean(current));
  useEffect(() => {
    if (!current) return;
    playFoley("fanfare", 1);
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    window.requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); if (event.key === "Escape") setQueue((rest) => rest.slice(1)); } };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, [current]);

  if (!current) return null;
  const dismiss = () => setQueue((rest) => rest.slice(1));
  return <TopLayer rank={LAYER.celebration}><div className="series-celebration-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && dismiss()}>
    <div className="series-celebration" role="dialog" aria-modal="true" aria-labelledby="series-celebration-title">
      <span className="eyebrow" id="series-celebration-title">Records office · series complete</span>
      <SeriesCertificates seriesName={current.seriesName} rewards={current.rewards} />
      <p className="sr-only" aria-live="polite">{completionAnnouncement(current.seriesName, current.rewards)}</p>
      <button ref={closeRef} type="button" className="button primary" onClick={dismiss}>File it</button>
    </div>
    {!prefersReducedMotion() && <PaperConfetti key={current.seriesId} seed={current.seriesId.length * 31 + queue.length} count={110} gold />}
  </div></TopLayer>;
}
