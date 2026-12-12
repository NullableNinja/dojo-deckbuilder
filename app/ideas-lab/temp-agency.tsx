// Idea 7, Temp Agency (dev only): a Corporate Ladder floor staffed by ghosts of other players' runs. A ghost is a
// fighter, a deck list and a nameplate. Here each ghost's deck is what a seeded engine bout's bot really bought on its
// way up; fighting it is a real engine bout with that deck. The ghosts are local stand-ins for other players.
import { useMemo, useState } from "react";
import { FIGHTERS, pickSome, playBout, shortName, totalDamage, type Bout } from "./engine-bouts.ts";

const YOU = "DDB-CHR-CORE-021";
const SEED = 7100;
const NAMES = ["StaplerSam", "Ms. Overtime", "copier_jam", "TPS Tina", "Quarterly Kev", "inbox_zero", "Fax Machine Fran", "Breakroom Bo"];

type Ghost = { name: string; fighter: string; deck: string[]; floor: number; record: string; note: string };

/** A ghost: the cards a bot really bought over a seeded bout, kept with the fighter that bought them. */
function ghostAt(index: number): Ghost {
  const fighter = pickSome(FIGHTERS.filter((card) => card.catalogId !== YOU), 3, SEED + index)[index % 3].catalogId;
  const run = playBout({ seed: SEED + 40 + index, fighters: [fighter, pickSome(FIGHTERS, 1, SEED + 80 + index)[0].catalogId] });
  const deck = run.events.filter((event) => event.type === "purchase" && Number(event.player) === 0).map((event) => String(event.card).split("#")[0]);
  return { name: NAMES[(index * 3) % NAMES.length], fighter, deck, floor: 4, record: `${3 + (index % 3)}–${index % 2}`, note: ["Ran it back twice.", "All gas, no Guard.", "Saved up for the big one."][index % 3] };
}

export default function TempAgency() {
  const ghosts = useMemo(() => [0, 1, 2].map(ghostAt), []);
  const [open, setOpen] = useState<number | null>(null);
  const [result, setResult] = useState<Bout | null>(null);
  const ghost = open === null ? null : ghosts[open];

  const fight = () => { if (ghost) setResult(playBout({ seed: SEED + 900 + (open ?? 0), fighters: [YOU, ghost.fighter], decks: [[], ghost.deck] })); };

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="ta-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="ta-title">Floor 4 · pick a door</h2>
      <p className="il-small">{shortName(YOU)} is climbing. Behind each door: a temp from another player's run, at this same floor.</p>
      <ul className="il-rows">
        {ghosts.map((entry, index) => <li key={entry.name}>
          <span><b>{entry.name}</b><br /><span className="il-small il-muted">{shortName(entry.fighter)} · run {entry.record}<br />{entry.deck.length ? `Bought: ${entry.deck.slice(0, 3).map(shortName).join(", ")}${entry.deck.length > 3 ? ` +${entry.deck.length - 3}` : ""}` : "Starter deck only"}</span></span>
          <button type="button" className="il-btn" aria-expanded={open === index} aria-controls="ta-dossier-sheet" onClick={() => { setOpen(open === index ? null : index); setResult(null); }}>{open === index ? "Close" : "Dossier"}</button>
        </li>)}
      </ul>
    </section>
    {ghost && <section id="ta-dossier-sheet" className="il-sheet il-sheet--manila" aria-labelledby="ta-dossier">
      <h2 id="ta-dossier">{ghost.name}'s temp</h2>
      <p className="il-small"><b>{shortName(ghost.fighter)}</b> · "{ghost.note}"</p>
      <h3>Bought on the way up</h3>
      <p className="il-small">{ghost.deck.length ? ghost.deck.map(shortName).join(" · ") : "Nothing: starter deck only."}</p>
      {!result && <div className="il-actions"><button type="button" className="il-btn il-btn--primary il-btn--wide" onClick={fight}>Fight {ghost.name}'s temp</button></div>}
      {result && <div aria-live="polite">
        <p style={{ marginTop: 8 }}><span className={`il-stamp ${result.winner === 0 ? "il-stamp--brass" : "il-stamp--danger"}`}>{result.winner === 0 ? "Floor cleared" : "Sent home"}</span></p>
        <dl className="il-receipt"><dt>Rounds</dt><dd>{result.rounds}</dd><dt>You dealt</dt><dd>{totalDamage(result, 0)}</dd><dt>The temp dealt</dt><dd>{totalDamage(result, 1)}</dd></dl>
        <p className="il-small il-muted" style={{ marginTop: 8 }}>{ghost.name} gets a note: "{result.winner === 0 ? `Your temp lost to ${shortName(YOU)} on floor 4.` : `Your temp sent ${shortName(YOU)} home on floor 4. +5 Merit.`}"</p>
      </div>}
    </section>}
    <p className="il-small il-muted">Ghosts are saved when a player clears a floor. No live opponent, no waiting; nothing a ghost does is decided by its owner after it is saved.</p>
  </>;
}
