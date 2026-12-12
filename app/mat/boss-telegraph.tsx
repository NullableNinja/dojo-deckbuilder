// The Boss's telegraph on the mat (docs/story-mode-build-plan.md §5.2; docs/boss-encounter-contract.md "Events the mat
// can show"): an intent strip naming the Attack the Boss has announced, and a phase card when it enters a new phase.
// Shown for every encounter (Story Mode's act elites and the finale); absent in any other match. Presentation only,
// read from the engine (app/mat/boss-telegraph-state.ts); with reduced motion the card appears without its slide.
import { useEffect, useRef, useState } from "react";
import { bossTelegraph } from "./boss-telegraph-state";
import "./boss-telegraph.css";

const PHASE_CARD_MS = 2600;

export function BossTelegraphStrip({ game, tick, still }: { game: unknown; tick: number; still: boolean }) {
  const telegraph = bossTelegraph(game);
  const phaseKey = telegraph ? `${telegraph.encounter}:${telegraph.phase.index}` : null;
  const seen = useRef<string | null>(phaseKey);
  const [card, setCard] = useState<{ key: string; name: string; index: number; count: number; transition: string | null } | null>(null);
  // A phase card for each new phase after the first (the first is the encounter's own start).
  useEffect(() => {
    if (!telegraph || !phaseKey || phaseKey === seen.current) return;
    seen.current = phaseKey;
    if (telegraph.phase.index === 0) return;
    setCard({ key: phaseKey, ...telegraph.phase });
  }, [tick, phaseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each card comes down after its moment, on a timer of its own (a new tick does not restart or cancel it).
  const cardKey = card?.key ?? null;
  useEffect(() => {
    if (!cardKey) return;
    const timer = window.setTimeout(() => setCard((current) => (current?.key === cardKey ? null : current)), PHASE_CARD_MS);
    return () => window.clearTimeout(timer);
  }, [cardKey]);
  if (!telegraph) return null;
  const { phase, intent } = telegraph;
  return <div className={`boss-telegraph${still ? " is-still" : ""}`}>
    <p className="boss-intent" role="status" aria-live="polite">
      <span className="boss-intent-phase">Phase {phase.index + 1} of {phase.count} · {phase.name}</span>
      {intent ? <span className="boss-intent-next"><b>Next: {intent.name}</b>{intent.zone ? <i>{intent.zone}</i> : null}<small>{intent.telegraph}</small></span>
        : <span className="boss-intent-next is-quiet"><small>Nothing announced</small></span>}
    </p>
    {card && <div className="boss-phase-card" key={card.key} aria-hidden="true">
      <span>Phase {card.index + 1} of {card.count}</span>
      <strong>{card.name}</strong>
      {card.transition && <small>{card.transition}</small>}
    </div>}
  </div>;
}
