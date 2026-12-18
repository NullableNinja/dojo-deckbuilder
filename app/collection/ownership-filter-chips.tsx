// The All / Filed / Unfiled / Foil filter as a row of pressed buttons, shared by the Card Library filters and the
// series binder.
import { OWNERSHIP_FILTERS, type OwnershipFilter } from "./collection-filter";
import "./ownership-look.css";

/** All · Filed · Unfiled · Foil, as pressed buttons (one choice at a time). */
export function OwnershipFilterChips({ value, onChange, counts }: { value: OwnershipFilter; onChange: (next: OwnershipFilter) => void; counts?: Partial<Record<OwnershipFilter, number>> }) {
  return <div className="ownership-filters" role="group" aria-label="Show cards">
    {OWNERSHIP_FILTERS.map((entry) => <button key={entry.id} type="button" aria-pressed={value === entry.id} onClick={() => onChange(entry.id)}>
      {entry.label}{counts?.[entry.id] !== undefined && <span className="sr-only"> ({counts[entry.id]})</span>}
    </button>)}
  </div>;
}
