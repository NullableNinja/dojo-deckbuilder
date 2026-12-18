// Concept A, "Fight Card": the match as one printed bout poster. The decisive moment in one big picture (the winner
// standing over the fallen fighter on the fight's own Location), a headline the match earned, three stat callouts and
// the winner's Character card taped to the corner. A 4:5 poster, so it shares as one image. No motion is needed to
// read it: with motion on, it is printed in three quick passes (stage, figures, ink); reduced motion shows it whole.
import { CharacterCard } from "../../cards/character-card";
import type { CharacterCardData } from "../../cards/character-card-model.ts";
import { Standee, SheetActions, callouts, summaryOf, youWord } from "./parts";
import type { LabMatch } from "./lab-matches.ts";
import "./fight-card.css";

export function FightCard({ match, still }: { match: LabMatch; still: boolean }) {
  const { hl, fighters } = match;
  const w = hl.winner ?? 0;
  const l = (1 - w) as 0 | 1;
  const fin = hl.finisher!;
  const youWon = hl.winner === match.you;
  const winnerFaces = w === 0 ? "right" : "left";
  return <section className={`fc${still ? " is-still" : ""}`} aria-labelledby="fc-headline">
    <p className="sr-only">{summaryOf(match)}</p>
    <article className={`fc-poster fc-poster--${w === 0 ? "left" : "right"}`}>
      <header className="fc-band">
        <span className="fc-band-mode">{match.mode}</span>
        <span className="fc-band-where">{match.location ?? "The dojo"}</span>
        <span className="fc-band-round">Round {hl.rounds}</span>
      </header>
      <div className={`fc-stage${match.backdrop ? " has-backdrop" : ""}`} style={match.backdrop ? { ["--fc-backdrop" as string]: `url("${match.backdrop}")` } : undefined} aria-hidden="true">
        <span className="fc-burst" />
        <Standee fighter={fighters[l]} pose="defeat" facing={winnerFaces === "right" ? "left" : "right"} className="fc-fallen" />
        <Standee fighter={fighters[w]} pose="victory" facing={winnerFaces} className="fc-winner" />
        <span className="fc-move"><small>Finished with</small><b>{match.cardName(fin.card)}</b><i>−{fin.damage}</i></span>
        <span className={`fc-you fc-you--${match.you === w ? "winner" : "fallen"}`}>You</span>
      </div>
      <div className="fc-copy">
        <p className={`fc-verdict${youWon ? " is-win" : ""}`}>{youWord(match)}</p>
        <h2 id="fc-headline" className="fc-headline">{hl.headline}</h2>
        <p className="fc-deck">{hl.deck}</p>
      </div>
      <dl className="fc-stats">
          {callouts(match).map((stat) => <div key={stat.word}><dt>{stat.word}</dt><dd><b>{stat.big}</b><span>{stat.note}</span></dd></div>)}
      </dl>
      <div className="fc-card" aria-hidden="true"><span className="fc-tape" /><CharacterCard fighter={fighters[w].card as unknown as CharacterCardData} stamps={["Winner"]} decorative lazy={false} /></div>
      <footer className="fc-foot"><span>Dojo Deckbuilder</span><span>{fighters[0].short} vs {fighters[1].short}</span></footer>
    </article>
    <SheetActions match={match} shareLabel="Share the poster" />
  </section>;
}
