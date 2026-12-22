// The Card Library screen's count line (app/cards/library-screen.tsx): the whole Library and what you have collected,
// or how many cards pass the search and the filters.

export type LibraryCount = { total: number; matches: number; collected: number | null; binder: boolean; filtering: boolean };

/** "634 cards · 100 collected"; "12 of 634 cards" while a search or a filter is on; "5 saved cards" in the Dojo Binder. */
export function libraryCountWords({ total, matches, collected, binder, filtering }: LibraryCount) {
  const noun = binder ? "saved cards" : "cards";
  if (filtering) return `${matches} of ${total} ${noun}`;
  const counted = `${total} ${total === 1 ? noun.replace(/s$/, "") : noun}`;
  return collected !== null && !binder ? `${counted} · ${collected} collected` : counted;
}
