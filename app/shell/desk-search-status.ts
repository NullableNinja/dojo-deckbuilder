// The Desk search's one live status line (app/shell/desk.tsx): what a screen reader hears as the results change. One
// region only, and it never says "0 results" while the search index is still loading (it said so beside the visible
// "Searching the cabinet…", a11y lane, scanner pass 2).

/** The words for the status region: empty under 2 characters, "Searching…" until the index loads, then the count. */
export function deskSearchStatus(query: string, indexReady: boolean, count: number): string {
  const typed = query.trim();
  if (typed.length < 2) return "";
  if (!indexReady) return "Searching the cabinet…";
  if (count === 0) return `Nothing on file for “${typed}”.`;
  return `${count} ${count === 1 ? "result" : "results"}`;
}
