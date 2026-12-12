// Idea 1, Hiring Round (dev only): pick a fighter, draft eight cards one of three at a time, then fight real engine
// bouts with the picks shuffled into your deck, until three hires (wins) or two warning slips (losses).
import { useMemo, useState } from "react";
import { DECK_CARDS, FIGHTERS, pickSome, playBout, shortName, totalDamage, type Bout } from "./engine-bouts.ts";
import { MiniCard } from "./parts.tsx";

const PICKS = 8;
const SEED = 4100;
const WINS = 3;
const STRIKES = 2;

export default function HiringRound() {
  const fighterOffer = useMemo(() => pickSome(FIGHTERS, 3, SEED), []);
  const [fighter, setFighter] = useState<string | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [bouts, setBouts] = useState<Bout[]>([]);
  const offer = useMemo(() => pickSome(DECK_CARDS, 3, SEED + 17 * (picks.length + 1)), [picks.length]);
  const opponents = useMemo(() => pickSome(FIGHTERS.filter((card) => card.catalogId !== fighter), 6, SEED + 99), [fighter]);
  const wins = bouts.filter((bout) => bout.winner === 0).length;
  const strikes = bouts.length - wins;
  const over = wins >= WINS || strikes >= STRIKES;

  if (!fighter) return <section className="il-sheet il-sheet--clip" aria-labelledby="hr-pick">
    <h2 id="hr-pick">Who are we hiring?</h2>
    <p className="il-muted il-small">Three résumés on the desk. Your pick fights every bout of this round.</p>
    <div className="il-choices">
      {fighterOffer.map((card) => <button key={card.catalogId} type="button" className="il-choice" onClick={() => setFighter(card.catalogId)}>
        <span className="il-choice-name">{shortName(card.catalogId)}</span>
        <span className="il-choice-meta">{card.stats ? Object.entries(card.stats).slice(0, 3).map(([key, value]) => `${key} ${value}`).join(" · ") : "Fighter"}</span>
      </button>)}
    </div>
  </section>;

  if (picks.length < PICKS) return <section className="il-sheet il-sheet--clip" aria-labelledby="hr-draft">
    <h2 id="hr-draft">Résumé {picks.length + 1} of {PICKS}</h2>
    <p className="il-muted il-small">Take one. The other two go back in the pile. {shortName(fighter)} starts with the usual starter deck plus your picks.</p>
    <div className="il-choices">
      {offer.map((card) => <button key={card.catalogId} type="button" className="il-choice" onClick={() => setPicks([...picks, card.catalogId])}>
        <span className="il-sr">Hire: </span><MiniCard card={card} full />
      </button>)}
    </div>
    {picks.length > 0 && <p className="il-small il-muted" style={{ marginTop: 10 }}>Hired so far: {picks.map(shortName).join(", ")}</p>}
  </section>;

  const fight = () => {
    const opponent = opponents[bouts.length % opponents.length];
    setBouts([...bouts, playBout({ seed: SEED + 500 + bouts.length, fighters: [fighter, opponent.catalogId], decks: [picks] })]);
  };

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="hr-run">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="hr-run">The round</h2>
      <p className="il-small">Three hires before two warning slips. Each bout is a real engine match; your eight picks are shuffled into {shortName(fighter)}'s deck.</p>
      <dl className="il-receipt" aria-live="polite">
        <dt>Hires (wins)</dt><dd>{"■".repeat(wins)}{"□".repeat(Math.max(0, WINS - wins))} {wins}/{WINS}</dd>
        <dt>Warning slips</dt><dd>{"■".repeat(strikes)}{"□".repeat(Math.max(0, STRIKES - strikes))} {strikes}/{STRIKES}</dd>
      </dl>
      <ol className="il-rows" style={{ marginTop: 8 }}>
        {bouts.map((bout, index) => <li key={index}>
          <span>Bout {index + 1}: vs {shortName(bout.seats[1].catalogId)}<br /><span className="il-small il-muted">{bout.rounds} rounds · you dealt {totalDamage(bout, 0)}</span></span>
          {bout.winner === 0 ? <span className="il-stamp il-stamp--brass">Hired</span> : <span className="il-stamp il-stamp--danger">Slip</span>}
        </li>)}
      </ol>
      <div className="il-actions">
        {!over && <button type="button" className="il-btn il-btn--primary il-btn--wide" onClick={fight}>Fight bout {bouts.length + 1}</button>}
      </div>
    </section>
    {over && <section className="il-sheet il-sheet--manila" aria-labelledby="hr-end">
      <h2 id="hr-end">{wins >= WINS ? "Round cleared" : "Round over"}</h2>
      <dl className="il-receipt">
        <dt>Merit</dt><dd>{40 + wins * 30}</dd>
        <dt>Keep one hire</dt><dd>{wins >= 2 ? "Yes" : "No"}</dd>
      </dl>
      <p className="il-small il-muted" style={{ marginTop: 8 }}>The temp deck is dissolved; with two or more wins you keep one drafted card for the collection.</p>
      <div className="il-actions"><button type="button" className="il-btn" onClick={() => { setFighter(null); setPicks([]); setBouts([]); }}>New round</button></div>
    </section>}
    <section className="il-sheet" aria-labelledby="hr-deck">
      <h3 id="hr-deck">Your eight hires</h3>
      <p className="il-small">{picks.map(shortName).join(" · ")}</p>
    </section>
  </>;
}
