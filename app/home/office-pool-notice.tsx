// The Office Pool's notice on the Bulletin's cork (app/home/bulletin-board.tsx): this week's bracket at a glance and the
// button that opens the bracket sheet (app/home/office-pool-sheet.tsx) under the board. Light: no engine, no reel.
import type { RefObject } from "react";
import { MAX_POINTS, poolFor, poolScore, roundsPlayed, ROUND_NAMES, bracketComplete } from "./office-pool.ts";
import { readPoolEntry } from "./office-pool-store.ts";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import "./office-pool-notice.css";

const nameOf = new Map(FIGHTER_CARDS.map((card) => [card.catalogId, card.name.split(",")[0]]));

export function OfficePoolNotice({ week, roster, open, onToggle, buttonRef }: { week: number; roster: string[]; open: boolean; onToggle: () => void; buttonRef: RefObject<HTMLButtonElement | null> }) {
  const entry = readPoolEntry(week);
  const played = roundsPlayed(entry.results);
  const champion = entry.results[2][0];
  const status = played === ROUND_NAMES.length
    ? `Champion: ${nameOf.get(champion ?? "") ?? champion}. You scored ${poolScore(entry.picks, entry.results)} of ${MAX_POINTS}.`
    : played > 0 ? `Picks locked. Next up: the ${ROUND_NAMES[played]}.`
    : bracketComplete(entry.picks) ? "Your bracket is filled in. Lock it to start the Quarterfinals." : "Eight fighters, seven engine bouts. Pick every winner before the bell.";
  const field = poolFor(week, roster).field.slice(0, 2).map((id) => nameOf.get(id) ?? id);
  return <article className="bulletin-notice bulletin-notice--pool">
    <i className="bulletin-pin" aria-hidden="true" />
    <span className="bulletin-kicker">Pick · Office Pool</span>
    <h3>This week's bracket</h3>
    <p>{status}</p>
    {played === 0 && <p>Opening bout: <b>{field[0]}</b> vs <b>{field[1]}</b>.</p>}
    <button ref={buttonRef} type="button" className="button ghost" aria-expanded={open} aria-controls="office-pool-sheet" onClick={onToggle}>{open ? "Close the pool" : played > 0 ? "Open the pool" : "Fill in my bracket"}</button>
  </article>;
}
