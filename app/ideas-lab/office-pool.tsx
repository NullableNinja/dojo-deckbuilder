// Idea 4, Office Pool (dev only): fill in an eight-fighter bracket, then the engine plays it round by round. Every bout
// is a real seeded engine match between bots; points are 1, 2 and 4 per correct pick by round.
import { useMemo, useState } from "react";
import { FIGHTERS, pickSome, playBout, shortName } from "./engine-bouts.ts";

const SEED = 3300;
const POINTS = [1, 2, 4];
const ROUND_NAMES = ["Quarterfinals", "Semifinals", "Final"];
const FLOOR = [{ name: "Desk 4B", points: 9 }, { name: "Mailroom", points: 7 }, { name: "Night audit", points: 5 }];

type Slot = string | null;

/** Who meets in each round: the seeds for round 0, then the winners (picked or played) of the round before. */
function pairs(entrants: Slot[]): [Slot, Slot][] {
  const list: [Slot, Slot][] = [];
  for (let i = 0; i < entrants.length; i += 2) list.push([entrants[i], entrants[i + 1]]);
  return list;
}

export default function OfficePool() {
  const field = useMemo(() => pickSome(FIGHTERS, 8, SEED).map((card) => card.catalogId), []);
  const [picks, setPicks] = useState<Slot[][]>([Array(4).fill(null), Array(2).fill(null), [null]]);
  const [played, setPlayed] = useState<string[][]>([]);
  const locked = played.length > 0;
  const entrantsFor = (round: number, source: Slot[][]): Slot[] => (round === 0 ? field : source[round - 1]);
  const ready = picks.every((round) => round.every(Boolean));

  const pick = (round: number, match: number, fighter: Slot) => {
    if (locked || !fighter) return;
    const next = picks.map((list) => [...list]);
    const previous = next[round][match];
    next[round][match] = fighter;
    // A changed pick clears that fighter's later picks that no longer have them in the bracket.
    for (let later = round + 1; later < next.length; later += 1) next[later] = next[later].map((slot) => (slot === previous ? null : slot));
    setPicks(next);
  };

  const playRound = () => {
    const round = played.length;
    const entrants = round === 0 ? field : played[round - 1];
    const winners = pairs(entrants).map(([a, b], index) => {
      const bout = playBout({ seed: SEED + round * 10 + index, fighters: [a!, b!] });
      return bout.winner === 0 ? a! : b!;
    });
    setPlayed([...played, winners]);
  };

  const score = played.reduce((sum, winners, round) => sum + winners.filter((winner, match) => picks[round][match] === winner).length * POINTS[round], 0);

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="op-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="op-title">This week's bracket</h2>
      <p className="il-small">{locked ? "Picks are locked. The engine settles each round." : "Tap who wins each bout. Later rounds fill in from your picks."}</p>
      {ROUND_NAMES.map((name, round) => {
        const entrants = entrantsFor(round, picks);
        return <div key={name} style={{ marginBottom: 10 }}>
          <h3>{name} · {POINTS[round]} pt each</h3>
          {pairs(entrants).map(([a, b], match) => {
            const result = played[round]?.[match];
            return <div key={match} role="group" aria-label={`${name} bout ${match + 1}`} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 6 }}>
              {[a, b].map((fighter, side) => {
                const chosen = picks[round][match] === fighter && fighter !== null;
                const mark = `${result && chosen ? (result === fighter ? " ✓ your pick" : " ✗ your pick") : ""}${result === fighter && !chosen ? " · won" : ""}`;
                return <button key={side} type="button" className="il-choice" aria-pressed={chosen} disabled={!fighter} aria-disabled={locked || undefined} onClick={() => pick(round, match, fighter)} style={{ minHeight: 48, justifyContent: "center" }}>
                  <span className="il-choice-name">{fighter ? shortName(fighter) : "—"}{mark}</span>
                </button>;
              })}
            </div>;
          })}
        </div>;
      })}
      <div className="il-actions">
        {played.length < 3 && <button type="button" className="il-btn il-btn--primary il-btn--wide" disabled={!ready} onClick={playRound}>{locked ? `Play the ${ROUND_NAMES[played.length]}` : ready ? "Lock picks and play the Quarterfinals" : "Pick every bout first"}</button>}
      </div>
    </section>
    {locked && <section className="il-sheet il-sheet--manila" aria-labelledby="op-board">
      <h2 id="op-board">The floor's pool</h2>
      <ol className="il-rows" aria-live="polite">
        {[...FLOOR, { name: "You", points: score }].sort((a, b) => b.points - a.points).map((entry) => <li key={entry.name}><span>{entry.name === "You" ? <b>You</b> : entry.name}</span><b>{entry.points} pts</b></li>)}
      </ol>
      {played.length === 3 && <p style={{ marginTop: 8 }}><span className="il-stamp il-stamp--brass">Champion: {shortName(played[2][0])}</span></p>}
    </section>}
  </>;
}
