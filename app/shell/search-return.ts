// Coming Back to #search from a result (app/shell/search-page.tsx). The page writes what was on screen into its own
// history entry as a result opens: which result, the filters on and the groups shown in full. Back then rebuilds the
// same list, so the phone screen's restored scroll (app/ui/pf-screen.tsx) lands on the same rows, and focus returns to
// the result that was opened, the way a closed sheet returns it to its opener. Only a fresh visit, with nothing scrolled,
// focuses the search box: on a return the box is scrolled out of view, and focusing it there would be invisible (and
// could raise a phone's keyboard).
import { useEffect, useRef, useState } from "react";
import type { SearchResultType } from "./search";
import { savedScreenScroll } from "../ui/pf-screen";

/** Entry-local (the "entry:" prefix, app/shell/routing.ts): a new visit never inherits another entry's return. */
const RETURN_STATE = "entry:searchReturn";

export type SearchReturn = { result: string; types: SearchResultType[]; groups: SearchResultType[] };

/** The return this history entry holds, read once as the page mounts; null on a fresh visit. */
export function useSearchReturn(): SearchReturn | null {
  const [saved] = useState<SearchReturn | null>(() => {
    const entry = typeof window === "undefined" ? null : window.history.state?.[RETURN_STATE];
    return entry && typeof entry.result === "string" ? entry : null;
  });
  return saved;
}

/** Writes the return into the current entry, before the result's page takes the next one. */
export function rememberSearchReturn(entry: SearchReturn) {
  window.history.replaceState({ ...(window.history.state ?? {}), [RETURN_STATE]: entry }, "", window.location.href);
}

/** A result's identity on the page: its button carries it as data-result, and the return names it. */
export const searchResultKey = (result: { type: string; title: string; detail: string }) => `${result.type}-${result.title}-${result.detail}`;

/**
 * Focus on arrival, without scrolling: back to the opened result on a return, else the search box when the screen has
 * nothing scrolled. A Back that finds neither leaves focus to the shell's own landing (app/shell/route-focus.ts).
 */
export function useArrivalFocus(returning: SearchReturn | null) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const opened = returning && [...document.querySelectorAll<HTMLElement>("[data-result]")].find((button) => button.dataset.result === returning.result);
    if (opened) opened.focus({ preventScroll: true });
    else if (!returning && savedScreenScroll() === 0) input.current?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return input;
}

/** The phone's "Show all" groups: those the return names at first, then none again whenever the query changes. */
export function useShownInFull(query: string, returning: SearchReturn | null) {
  const [opened, setOpened] = useState<SearchResultType[]>(() => returning?.groups ?? []);
  const previous = useRef(query);
  useEffect(() => { if (query !== previous.current) { previous.current = query; setOpened([]); } }, [query]);
  return [opened, setOpened] as const;
}
