// The Boss's telegraph on the mat (docs/story-mode-build-plan.md §5.2; docs/boss-encounter-contract.md "Events the mat
// can show"): an intent strip naming the Attack the Boss has announced, and a phase card when it enters a new phase.
// Shown for every encounter on the original Boss rules (Story Mode's act elites and the finale); a Bosses V3 fight shows
// its own header (app/mat/boss-v3-strip.tsx). Presentation only, read from the engine (app/mat/boss-telegraph-state.ts);
// with reduced motion the card appears without its slide.
import { useEffect, useRef, useState } from "react";
import { BossV3Announcer, BossV3Strip } from "./boss-v3-strip";
import { isBossV3Fight } from "./boss-v3-header";
import { bossTelegraph } from "./boss-telegraph-state";
import "./boss-telegraph.css";

/** The mat's act() sends each play-attack aimed where the Boss header says. */
export { aimedAction } from "./boss-telegraph-state";

const PHASE_CARD_MS = 2600;

type PhaseCard = { key: string; name: string; index: number; count: number; transition: string | null };

/** A phase card for each new phase after the first, taken down after its moment on a timer of its own. */
function usePhaseCard(phaseKey: string | null, phase: Omit<PhaseCard, "key"> | null, tick: number) {
  const seen = useRef<string | null>(phaseKey);
  const [card, setCard] = useState<PhaseCard | null>(null);
  useEffect(() => {
    if (!phase || !phaseKey || phaseKey === seen.current) return;
    seen.current = phaseKey;
    if (phase.index === 0) return;
    setCard({ key: phaseKey, ...phase });
  }, [tick, phaseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardKey = card?.key ?? null;
  useEffect(() => {
    if (!cardKey) return;
    const timer = window.setTimeout(() => setCard((current) => (current?.key === cardKey ? null : current)), PHASE_CARD_MS);
    return () => window.clearTimeout(timer);
  }, [cardKey]);
  return card;
}

const PhaseCardView = ({ card }: { card: PhaseCard }) => <div className="boss-phase-card" key={card.key} aria-hidden="true">
  <span>Phase {card.index + 1} of {card.count}</span>
  <strong>{card.name}</strong>
  {card.transition && <small>{card.transition}</small>}
</div>;

export function BossTelegraphStrip({ game, tick, still, compact = false }: { game: unknown; tick: number; still: boolean; compact?: boolean }) {
  if (isBossV3Fight(game)) return <><BossV3Announcer game={game} /><BossV3Strip game={game} tick={tick} still={still} compact={compact} /></>;
  return <IntentStrip game={game} tick={tick} still={still} />;
}

/** The original Boss rules: the intent strip naming the telegraphed Attack, and the phase card. */
function IntentStrip({ game, tick, still }: { game: unknown; tick: number; still: boolean }) {
  const telegraph = bossTelegraph(game);
  const phaseKey = telegraph ? `${telegraph.encounter}:${telegraph.phase.index}` : null;
  const card = usePhaseCard(phaseKey, telegraph?.phase ?? null, tick);
  if (!telegraph) return null;
  const { intent } = telegraph;
  return <div className={`boss-telegraph${still ? " is-still" : ""}`}>
    <p className="boss-intent" role="status" aria-live="polite">
      <span className="boss-intent-phase">Phase {telegraph.phase.index + 1} of {telegraph.phase.count} · {telegraph.phase.name}</span>
      {intent ? <span className="boss-intent-next"><b>Next: {intent.name}</b>{intent.zone ? <i>{intent.zone}</i> : null}<small>{intent.telegraph}</small></span>
        : <span className="boss-intent-next is-quiet"><small>Nothing announced</small></span>}
    </p>
    {card && <PhaseCardView card={card} />}
  </div>;
}
