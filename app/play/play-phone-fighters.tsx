// The phone fighter picker's parts: the search box with its live count, and one fighter's face to pick.
import { useId } from "react";
import { fighterPowers } from "../mat/fighter-abilities";
import { fighterArt, fighterStat, type SetupFighter } from "./play-setup-parts";

export type PhoneFighter = SetupFighter & { catalogId?: string };

export function FighterSearch({ query, count, onQuery }: { query: string; count: number; onQuery: (value: string) => void }) {
  const countId = useId();
  return <div className="play-picker-search">
    <div className="play-picker-search__row">
      <label className="play-search play-phone-search"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Find a fighter or power" aria-label="Search fighters" aria-describedby={countId} /></label>
      {query && <button type="button" className="button ghost" onClick={() => onQuery("")}>Clear</button>}
    </div>
    <p id={countId} className="play-picker-count" role="status">{count ? `${count} fighter${count === 1 ? "" : "s"}` : "No fighters match your search."}</p>
  </div>;
}

export function FighterFace({ fighter, on, order = 0, compare, disabled, onPick }: { fighter: PhoneFighter; on: boolean; order?: number; compare?: boolean; disabled?: boolean; onPick: () => void }) {
  const power = compare ? fighterPowers(fighter.rulesText)[0] : null;
  return <button type="button" className={`play-face${on ? " is-on" : ""}`} aria-pressed={on} disabled={disabled} onClick={onPick}>
    <img src={fighterArt(fighter)} alt="" loading="lazy" /><b>{fighter.name}</b>
    {on && <span className="play-face__mark" aria-hidden="true">{order || "✓"}</span>}
    {compare && <span className="play-face__details">
      <span>ATK {fighterStat(fighter, "ATK")} · DEF {fighterStat(fighter, "DEF")} · SPD {fighterStat(fighter, "Speed")}</span>
      {power && <small>{power.text}</small>}
    </span>}
  </button>;
}
