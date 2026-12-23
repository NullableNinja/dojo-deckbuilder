// The Card Library's filters (UX-09): the search, then card type, ownership and "Playable in matches". Wider than a
// phone they sit in one wrapping row as before. On a phone the search stays and one 44px Filters button, which counts
// the filters that are on, opens them in a bottom sheet with Clear filters. The empty grid offers the same clear.
import { useId, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { OwnershipFilterChips } from "../collection/ownership-filter-chips";
import { OWNERSHIP_FILTERS, type OwnershipFilter } from "../collection/collection-filter";
import { useModalDialog } from "../ui/modal-dialog";
import { useBackCloses } from "../shell/use-back-closes";
import { useMediaQuery } from "../ui/use-media-query";
import { PHONE_LAYOUT_QUERY } from "../ui/pf-screen";

export const STARTER_FILTER = "starter";
export const FAMILIES: [string, string][] = [["all", "All"], [STARTER_FILTER, "Starter deck"], ["attack", "Attacks"], ["defense", "Defenses"], ["kata", "Katas"], ["consumable", "Consumables"], ["weapon", "Weapons"], ["armor", "Armor"], ["gear", "Gear"], ["reaction", "Reactions"], ["combo", "Combos"], ["location", "Locations"], ["boss", "Bosses"]];

type CatalogFiltersProps = {
  query: string; setQuery: (query: string) => void;
  family: string; setFamily: (family: string) => void;
  playableOnly: boolean; setPlayableOnly: Dispatch<SetStateAction<boolean>>; canFilterPlayable: boolean;
  ownershipFilter: OwnershipFilter; setOwnershipFilter: (filter: OwnershipFilter) => void;
  matches: number;
};

/** How many filters are on (the search is counted where it shows, in its own field). */
export const activeFilters = ({ family, playableOnly, ownershipFilter }: Pick<CatalogFiltersProps, "family" | "playableOnly" | "ownershipFilter">) =>
  Number(family !== "all") + Number(playableOnly) + Number(ownershipFilter !== "all");

/** Every filter back to its default; the search is left as typed. */
export const clearFilters = ({ setFamily, setPlayableOnly, setOwnershipFilter }: Pick<CatalogFiltersProps, "setFamily" | "setPlayableOnly" | "setOwnershipFilter">) => {
  setFamily("all"); setPlayableOnly(false); setOwnershipFilter("all");
};

const Families = ({ family, setFamily }: Pick<CatalogFiltersProps, "family" | "setFamily">) => <div className="sp-families" role="group" aria-label="Card type">
  {FAMILIES.map(([id, label]) => <button key={id} type="button" className={family === id ? "is-active" : ""} aria-pressed={family === id} onClick={() => setFamily(id)}>{label}</button>)}
</div>;

const Playable = ({ playableOnly, setPlayableOnly, canFilterPlayable }: Pick<CatalogFiltersProps, "playableOnly" | "setPlayableOnly" | "canFilterPlayable">) =>
  <button type="button" className={`sp-playable${playableOnly ? " is-active" : ""}`} aria-pressed={playableOnly} disabled={!canFilterPlayable} onClick={() => setPlayableOnly((value) => !value)}>Playable in matches</button>;

/** The phone's sheet: one titled group per filter, then Clear filters and Done. */
function FilterSheet({ open, onClose, ...props }: CatalogFiltersProps & { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(ref, open);
  useBackCloses(`filter-sheet:${titleId}`, open, onClose);
  const on = activeFilters(props);
  return <dialog ref={ref} className="sp-filter-sheet" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    {open && <div className="sp-filter-sheet__paper">
      <header className="sp-filter-sheet__head"><h2 id={titleId}>Filters</h2><button type="button" className="sp-filter-sheet__done" onClick={onClose}>Done · {props.matches}</button></header>
      <div className="sp-filter-sheet__body">
        <section aria-labelledby={`${titleId}-own`}><h3 id={`${titleId}-own`}>Ownership</h3><OwnershipFilterChips value={props.ownershipFilter} onChange={props.setOwnershipFilter} /></section>
        <section aria-labelledby={`${titleId}-play`}><h3 id={`${titleId}-play`}>Playable</h3><Playable {...props} /></section>
        <section aria-labelledby={`${titleId}-type`}><h3 id={`${titleId}-type`}>Card type</h3><Families {...props} /></section>
        <p className="sr-only" role="status">{props.matches} matching cards</p>
        <button type="button" className="button ghost sp-filter-clear" disabled={!on} onClick={() => clearFilters(props)}>Clear filters{on ? ` (${on})` : ""}</button>
      </div>
    </div>}
  </dialog>;
}

/** Search, card type, "Playable in matches" and the ownership chips (inline), or the search and a Filters button (phone). */
export function CatalogFilters(props: CatalogFiltersProps) {
  // A phone, upright or on its side, has room for the search and one Filters button only: one query, so a turn never
  // renders the inline row for a moment and drops the open sheet.
  const phone = useMediaQuery(PHONE_LAYOUT_QUERY);
  const [sheet, setSheet] = useState(false);
  const on = activeFilters(props);
  return <div className="sp-filters">
    <label className="sp-search"><span>Search the cards</span><input id="catalog-search" type="search" value={props.query} onChange={(event) => props.setQuery(event.target.value)} placeholder="Name, ID, rules or tag" /></label>
    {phone ? <>
      <button type="button" className={`sp-filters-open${on ? " is-active" : ""}`} aria-haspopup="dialog" aria-label={`Filters, ${on || "none"} on`} onClick={() => setSheet(true)}>
        Filters{on ? <b className="sp-filter-count" aria-hidden="true">{on}</b> : null}
      </button>
      <FilterSheet {...props} open={sheet} onClose={() => setSheet(false)} />
      {on > 0 && <div className="sp-active-filters" role="group" aria-label="Active filters">
        {props.family !== "all" && <button type="button" className="button ghost" onClick={() => props.setFamily("all")}>{FAMILIES.find(([id]) => id === props.family)?.[1]} ×</button>}
        {props.ownershipFilter !== "all" && <button type="button" className="button ghost" onClick={() => props.setOwnershipFilter("all")}>{OWNERSHIP_FILTERS.find(({ id }) => id === props.ownershipFilter)?.label} ×</button>}
        {props.playableOnly && <button type="button" className="button ghost" onClick={() => props.setPlayableOnly(false)}>Playable ×</button>}
      </div>}
    </> : <div className="sp-filter-row">
      <Families {...props} />
      <Playable {...props} />
      <OwnershipFilterChips value={props.ownershipFilter} onChange={props.setOwnershipFilter} />
    </div>}
  </div>;
}
