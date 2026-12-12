// Search's light half: query normalising and the result groups. No card or rule data, so the shell, the menus and the
// reference pages can import it without the search index (app/shell/search.ts). docs/performance-audit.md.
import type { SiteRoute } from "./routing";

export function normalizeSearchQuery(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export type SearchResultType = "place" | "card" | "rule" | "manual";

export type SearchResult = {
  type: SearchResultType;
  title: string;
  detail: string;
  body: string;
  identifier?: string;
  route: SiteRoute;
};

export const SEARCH_GROUP_ORDER: SearchResultType[] = ["place", "card", "manual", "rule"];
export const SEARCH_GROUP_LABELS: Record<SearchResultType, string> = {
  place: "Places",
  card: "Cards",
  rule: "Rules",
  manual: "Field Manual",
};
export const SEARCH_GROUP_NOTES: Record<SearchResultType, string> = {
  place: "Rooms of the dojo you can open",
  card: "Fighters, techniques, gear, locations & more",
  rule: "Canonical chapters and sections from the rulebook",
  manual: "Terms, rewards, the mat, modes, house rules and rulings",
};

export const groupSearchResults = (results: SearchResult[]) => SEARCH_GROUP_ORDER
  .map((type) => ({ type, results: results.filter((result) => result.type === type) }))
  .filter((group) => group.results.length > 0);
