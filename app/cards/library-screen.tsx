// The Card Library on a phone held upright, as one screen (app/ui/pf-screen.tsx, app-feel A). The head is the count
// ("634 cards · 100 collected", or "12 of 634 cards" while a search or a filter is on) over the search and the Filters
// button, pinned in one row. The body holds everything else: the ways to the Pack Counter and the Forge, All cards /
// Dojo Binder, About, the view row, the grid and "Show more", so the Library's length scrolls there and the page never
// does. There is no action row: a card is the action. An opened card's dossier sits over the screen, so Back finds the
// grid where it was. Wider screens keep the page's flow (app/cards/printing-page.tsx).
import type { ReactNode } from "react";
import { PfScreen } from "../ui/pf-screen";
import { libraryCountWords, type LibraryCount } from "./library-count";
import "./library-screen.css";

export function LibraryScreen({ count, filters, children }: { count: LibraryCount; filters: ReactNode; children: ReactNode }) {
  const head = <>
    <p className="library-screen-count" aria-hidden="true">{libraryCountWords(count)}</p>
    {filters}
  </>;
  return <PfScreen className="library-screen" head={head}>{children}</PfScreen>;
}
