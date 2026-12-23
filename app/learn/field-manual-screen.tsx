// The Field Manual on a phone held upright, as one screen (app/ui/pf-screen.tsx, app-feel A). The head is the search
// and the ways to search everything or go back to a match, so the search never scrolls away; the folders (the
// accordion) or the search results, and the About note, scroll in the body. There is no action row: an entry is the
// action. The shell's top bar names the page, so the title is for screen readers. Entries open as sheets over the
// screen, so Back and deep links (#manual/<tab>/<entry>, and an entry's part) behave as they did; the rows stay inside
// .manual-page, where the sheet's return finds them (app/learn/field-manual-page.tsx).
import type { ReactNode } from "react";
import { PfScreen } from "../ui/pf-screen";
import "./field-manual-screen.css";

export function ManualScreen({ search, children }: { search: ReactNode; children: ReactNode }) {
  const head = <header className="manual-head is-screen">
    <h1 id="manual-title" className="sr-only">Field Manual</h1>
    {search}
  </header>;
  return <PfScreen className="manual-screen" head={head}>{children}</PfScreen>;
}
