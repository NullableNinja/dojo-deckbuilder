// The Collection's Series tab on a phone held upright, as one screen (app/ui/pf-screen.tsx, app-feel A): the series and
// its count in a short head, the Collected / Uncollected / Foil filter pinned under it, the whole binder page scrolling
// in the body, and one action, to the Pack Counter for that series ("Open a pack" with a ticket, else "Get packs", where
// the counter sells or tells you how to earn one). Opening a card and coming Back finds the grid where it was: the
// screen's body keeps its scroll per history entry. Wider screens keep the series rail and the binder preview.
import { TICKET, type CareerState, type SeriesStatus } from "../career/career";
import { plural } from "../career/career-labels";
import { navigate } from "../shell/routing";
import { PfScreen } from "../ui/pf-screen";
import { useOwnershipFilter } from "./collection-filter";
import { collectionSeriesName } from "./collection-shelf";
import { OwnershipFilterChips } from "./ownership-filter-chips";
import { SeriesBinder } from "./series-binder";
import "./series-screen.css";

/** "Iron Wall", or "Iron Wall · Level 12" for a series still closed; the chosen one's count sits beside the picker. */
const optionLabel = (entry: SeriesStatus) => `${collectionSeriesName(entry.name)}${entry.unlocked ? "" : ` · Level ${entry.unlockLevel}`}`;

export function SeriesScreen({ series, chosen, state, onChoose }: { series: SeriesStatus[]; chosen: SeriesStatus; state: CareerState; onChoose: (id: string) => void }) {
  const [filter, setFilter] = useOwnershipFilter();
  const tickets = state.wallet[TICKET] ?? 0;
  const head = <>
    <div className="series-screen-title">
      <label className="series-screen-pick"><span className="sr-only">Card series</span>
        <select value={chosen.id} onChange={(event) => onChoose(event.target.value)}>{series.map((entry) => <option key={entry.id} value={entry.id}>{optionLabel(entry)}</option>)}</select>
      </label>
      <p><b>{chosen.owned} / {chosen.total}</b> collected{chosen.foils ? ` · ${plural(chosen.foils, "foil")}` : ""}{chosen.complete ? " · complete" : ""}</p>
    </div>
    <OwnershipFilterChips value={filter} onChange={setFilter} />
  </>;
  const action = <button type="button" className="button primary series-screen-action" onClick={() => navigate({ page: "collection", tab: "packs", seriesId: chosen.id })}>
    {tickets > 0 ? "Open a pack" : "Get packs"} <span aria-hidden="true">→</span>
  </button>;
  return <PfScreen className="series-screen" head={head} action={action}>
    <SeriesBinder key={chosen.id} series={chosen} state={state} headless />
  </PfScreen>;
}
