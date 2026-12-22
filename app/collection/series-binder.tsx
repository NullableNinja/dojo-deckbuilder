// A series as a binder page (docs/collection-packs-plan.md, section 4): every card in catalog order (the first eight, then
// a sheet with the rest, on the Collection's Series tab) with the filed or
// unfiled look, "18 / 43 filed · 2 foils", the Filed / Unfiled / Foil filter, the completion rewards printed at the
// bottom, and how many of your cards the Forge's Workshop can refine (it refines only cards you own).
import { useId, useMemo, useState } from "react";
import { FileSheet, OpenTheFile } from "../ui/file-sheet";
import { economy, type CareerState, type SeriesStatus } from "../career/career";
import { plural } from "../career/career-labels";
import { readCollection } from "./collection";
import { passesFilter, useOwnershipFilter } from "./collection-filter";
import { cardId, cardName, collectionSeriesName, CollectionCardArt, libraryRoute, seriesKeys, useCollectionFaces } from "./collection-shelf";
import { OwnershipFilterChips } from "./ownership-filter-chips";
import { OwnershipMark, ownershipClass, ownershipLabel } from "./ownership-mark";
import { serializeRoute } from "../shell/routing";
import { ModeButton } from "../play/mode-link";
import { certificateLabel } from "./series-certificates";
import { useCareer } from "../career/use-career";
import { refinableCards, refinementKey } from "../forge/workshop";
import { useRefinedCards } from "../cards/use-refined-cards";

/** The collection keys a Gold Star can refine (app/forge/workshop.ts: Second Printing Market Attacks and Defenses). */
const REFINABLE = new Set(refinableCards().map((entry) => refinementKey(entry.card.catalogId)));

/** Cards shown on the Collection's binder page before "Open the file" (docs/design/pages/design.md, B6). */
export const BINDER_PREVIEW = 8;

/**
 * One series' binder page. `preview` (the Collection's Series tab) shows the first eight cards that pass the filter
 * and a door to the whole page in a sheet; without it (inside that sheet) every card is shown. `headless`: a phone
 * screen (app/collection/series-screen.tsx) shows the name, count and filter in its own head, so the page starts with
 * its cards.
 */
export function SeriesBinder({ series, state, preview = false, headless = false }: { series: SeriesStatus; state: CareerState; preview?: boolean; headless?: boolean }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const titleId = useId();
  const career = useCareer();
  const faces = useCollectionFaces();
  const [filter, setFilter] = useOwnershipFilter();
  const collection = readCollection(state.openDojo ? "open-dojo" : "career", career);
  const name = collectionSeriesName(series.name);
  const keys = useMemo(() => seriesKeys(series.id), [series.id]);
  const shown = keys.filter((key) => passesFilter(filter, collection.look(key), collection.foil(key)));
  const owned = economy.ownedCards(state);
  const refined = useRefinedCards();
  const refinable = keys.filter((key) => REFINABLE.has(key) && owned.has(key) && !refined.has(cardId(key))).length;
  const improved = keys.filter((key) => refined.has(cardId(key))).length;
  return <section className={`series-binder${headless ? " is-headless" : ""}`} aria-labelledby={headless ? undefined : titleId} aria-label={headless ? `${name} binder page` : undefined}>
    {!headless && <header className={`series-binder-head${preview ? "" : " is-in-sheet"}`}>
      <div>
        <span className="eyebrow">Binder page</span>
        <h2 id={titleId}>{name}</h2>
        <p><b>{series.owned} / {series.total}</b> collected{series.foils ? ` · ${plural(series.foils, "foil")}` : ""}{series.complete ? " · complete" : ""}</p>
      </div>
      <OwnershipFilterChips value={filter} onChange={setFilter} />
    </header>}
    {shown.length ? <ul className={`series-binder-grid${preview ? " is-preview" : ""}`} data-pager-ignore={preview ? "" : undefined}>
      {(preview ? shown.slice(0, BINDER_PREVIEW) : shown).map((key) => {
        const look = collection.look(key);
        const refinement = look === "unfiled" ? undefined : refined.get(cardId(key));
        return <li key={key}><a className={`series-binder-card ${ownershipClass(look)}`} href={serializeRoute(libraryRoute(key))} aria-label={`${cardName(key)}. ${ownershipLabel(look, name)}${refinement ? ` Improved with a Gold Star: +${refinement.amount} ${refinement.stat}.` : ""} Open in the Card Library.`}>
          <CollectionCardArt cardKey={key} faces={faces} refined={refinement} />
          <OwnershipMark look={look} seriesName={name} />
        </a></li>;
      })}
    </ul> : <p className="series-binder-empty">No cards in this series match that filter.</p>}
    {preview && shown.length > BINDER_PREVIEW && <OpenTheFile note={`${shown.length - BINDER_PREVIEW} more on this page`} onOpen={() => setSheetOpen(true)}>All {shown.length} cards in {name}</OpenTheFile>}
    {preview && <FileSheet open={sheetOpen} onClose={() => setSheetOpen(false)} eyebrow="Binder page" title={name} className="series-binder-sheet">
      <SeriesBinder series={series} state={state} />
    </FileSheet>}
    <footer className="series-binder-foot">
      {series.rewards.length > 0 && <div><h3>{series.complete ? "Paid on completion" : "Completing it pays"}</h3><ul>{series.rewards.map((reward, index) => <li key={`${reward.kind}-${index}`}>{certificateLabel(reward)}</li>)}</ul></div>}
      {improved > 0 && <p><span aria-hidden="true">★ </span>{improved} {improved === 1 ? "card" : "cards"} in this series {improved === 1 ? "is" : "are"} improved with a Gold Star: {improved === 1 ? "it shows" : "they show"} the improved number and the ★ mark.</p>}
      {refinable > 0 && <p>{refinable}{improved > 0 ? " more" : ""} of your {refinable === 1 ? "card" : "cards"} from this series can be improved with a Gold Star in the Forge. <ModeButton route={{ page: "forge", screen: "improve" }} className="text-link">Improve a card →</ModeButton></p>}
    </footer>
  </section>;
}
