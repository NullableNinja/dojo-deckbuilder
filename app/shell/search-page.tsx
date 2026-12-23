// #search: one box over cards, rules, the Field Manual and places, with recent searches and results in groups. On a
// phone held upright the page is one screen (app/ui/pf-screen.tsx).
import { useEffect, useMemo, useRef, useState } from "react";
import {
  SEARCH_GROUP_LABELS,
  SEARCH_GROUP_NOTES,
  SEARCH_GROUP_ORDER,
  groupSearchResults,
  normalizeSearchQuery,
  searchDojo,
  type SearchResult,
  type SearchResultType,
} from "./search";
import { navigate, replaceRoute } from "./routing";
import { escapeRegExp } from "../learn/rule-chapters";
import { PERSONAL_STORAGE_KEYS, readStoredList, writeStoredList } from "../career/personal-record";
import { sealedResult, type SealOf } from "./desk-drawers";
import { useModeAccess } from "../play/mode-gate";
import { useMediaQuery } from "../ui/use-media-query";
import { PfScreen } from "../ui/pf-screen";
import { ReturnToMatch } from "../learn/reference-links";
import "./search-page.css";

const RECENT_LIMIT = 6;
/** Results a group shows on a phone before its "Show all" button. */
const PHONE_GROUP_CAP = 5;
const SUGGESTIONS = ["Flow", "Reversal", "Market Mercy", "Tempo", "Belt Exam", "Quick Duel", "DDB-RUL-001"];



function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escapeRegExp(query)})`, "gi"));
  return <>{parts.map((part, index) => index % 2 ? <mark key={index}>{part}</mark> : part)}</>;
}

const SEARCH_GROUP_ICONS: Record<SearchResultType, string> = {
  place: "➜",
  card: "◇",
  rule: "§",
  manual: "Aa",
};

const searchGroupId = (type: SearchResultType) => `search-${type.replace(/\s+/g, "-")}`;
const searchTypeClass = (type: SearchResultType) => type.replace(/\s+/g, "-");

/** Results counted by type, every type listed (0 when none). */
function countByType(results: SearchResult[]) {
  return SEARCH_GROUP_ORDER.reduce<Record<SearchResultType, number>>((counts, type) => {
    counts[type] = results.filter((result) => result.type === type).length;
    return counts;
  }, { place: 0, card: 0, rule: 0, manual: 0 });
}

/** The searches the player filed (opened a result for), newest first, kept on this device. */
function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>(() => readStoredList(PERSONAL_STORAGE_KEYS.recentSearches).slice(0, RECENT_LIMIT));
  const store = (next: string[]) => { writeStoredList(PERSONAL_STORAGE_KEYS.recentSearches, next); setRecent(next); };
  const remember = (query: string) => {
    const filed = query.normalize("NFKC").trim().replace(/\s+/g, " ");
    store([filed, ...recent.filter((entry) => normalizeSearchQuery(entry) !== normalizeSearchQuery(filed))].slice(0, RECENT_LIMIT));
  };
  return { recent, remember, clear: () => store([]) };
}

/** The hero's paper pile: decoration only. */
function SearchPaperArt() {
  return <div className="search-page-paper-art" aria-hidden="true">
    <span className="search-paper search-paper-one">RULES</span>
    <span className="search-paper search-paper-two">CARDS</span>
    <span className="search-paper search-paper-three">?</span>
    <span className="search-paper-clip" />
    <span className="search-paper-stamp">DOJO<br />INDEX</span>
  </div>;
}

/** Before two characters: what to type, the recent searches (with Shred) and a few suggestions. */
function SearchPrompt({ recent, onSearch, onShred }: { recent: string[]; onSearch: (query: string) => void; onShred: () => void }) {
  return <section className="search-page-empty paper-stack" aria-live="polite">
    <span className="eyebrow">Search the filing cabinet</span>
    <h2>Type at least two characters.</h2>
    <p>Try a card name, catalog ID, rules phrase, Field Manual term, ruling number, or house-rule name.</p>
    {recent.length > 0 && <div className="search-chip-row" role="group" aria-label="Recent searches"><span>Recently filed</span>{recent.map((entry) => <button type="button" className="search-chip is-recent" key={entry} onClick={() => onSearch(entry)}>{entry}</button>)}<button type="button" className="search-chip-clear" onClick={onShred}>Shred</button></div>}
    <div className="search-chip-row" role="group" aria-label="Suggested searches"><span>Try</span>{SUGGESTIONS.map((entry) => <button type="button" className="search-chip" key={entry} onClick={() => onSearch(entry)}>{entry}</button>)}</div>
  </section>;
}

/** A search with no results: clear it, or search for something that always matches. */
function NoResults({ query, onSearch, onClear }: { query: string; onSearch: (query: string) => void; onClear: () => void }) {
  return <section className="search-page-empty paper-stack" aria-live="polite">
    <span className="eyebrow">Nothing in the drawer</span>
    <h2>No results for “{query}”.</h2>
    <p>Try a shorter phrase, a catalog ID, or a more general rules term.</p>
    <div className="search-chip-row" role="group" aria-label="Try another search">
      <button type="button" className="search-chip" onClick={onClear}>Clear search</button>
      <button type="button" className="search-chip" onClick={() => onSearch("Merit")}>Search for Merit</button>
    </div>
  </section>;
}

/**
 * The search box, focused when the page opens, without scrolling to it: on a phone screen the body is not sized yet when
 * the page mounts, and a scroll to reach the box then left the search desk's head cut off once it was.
 */
function useFocusedOnMount() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  return input;
}

export default function SearchPage({ query = "" }: { query?: string }) {
  const [draftQuery, setDraftQuery] = useState(query);
  const [activeTypes, setActiveTypes] = useState<SearchResultType[]>(SEARCH_GROUP_ORDER);
  const searchInput = useFocusedOnMount();
  const recentSearches = useRecentSearches();

  useEffect(() => setDraftQuery(query), [query]);

  const normalizedQuery = normalizeSearchQuery(draftQuery);
  // A place the player has not opened yet is never listed: it arrives with the unlock reveal (app/mode-reveal.tsx).
  const access = useModeAccess();
  const sealOf = useMemo<SealOf>(() => (place) => (place.mode && access.forMode(place.mode)?.open === false ? { level: 0 } : null), [access]);
  const results = useMemo(() => searchDojo(draftQuery).filter((result) => !sealedResult(result, sealOf)), [draftQuery, sealOf]);
  const typeCounts = useMemo(() => countByType(results), [results]);
  const filteredResults = useMemo(() => results.filter((result) => activeTypes.includes(result.type)), [activeTypes, results]);
  const phone = useMediaQuery("(max-width: 600px)");
  const isExactManual = (result: SearchResult) => result.type === "manual" && normalizeSearchQuery(result.title) === normalizedQuery;
  const groups = groupSearchResults(filteredResults);
  if (phone && filteredResults.some(isExactManual)) groups.sort((a, b) => Number(b.type === "manual") - Number(a.type === "manual"));
  const matchingTypes = phone ? SEARCH_GROUP_ORDER.filter((type) => typeCounts[type] > 0) : SEARCH_GROUP_ORDER;
  const emptyTypes = phone ? SEARCH_GROUP_ORDER.filter((type) => typeCounts[type] === 0) : [];
  // On a phone each group shows its first few results with a "Show all" button, so a common word is not 20 screens of
  // scroll (mobile audit shell-2). The cap resets when the query changes.
  const [opened, setOpened] = useState<SearchResultType[]>([]);
  useEffect(() => { setOpened([]); }, [normalizedQuery]);
  const shownOf = (type: SearchResultType, count: number) => (phone && !opened.includes(type) ? Math.min(count, PHONE_GROUP_CAP) : count);
  const shownResults = groups.reduce((total, { type, results }) => total + shownOf(type, results.length), 0);
  const allFiltersActive = activeTypes.length === SEARCH_GROUP_ORDER.length;

  const updateQuery = (nextQuery: string) => {
    setDraftQuery(nextQuery);
    const trimmed = nextQuery.normalize("NFKC").trim().replace(/\s+/g, " ");
    replaceRoute(trimmed ? { page: "search", query: trimmed } : { page: "search" });
  };

  const toggleType = (type: SearchResultType) => {
    setActiveTypes((current) => current.includes(type)
      ? current.filter((entry) => entry !== type)
      : SEARCH_GROUP_ORDER.filter((entry) => entry === type || current.includes(entry)));
  };

  const filterButton = (type: SearchResultType) => {
    const selected = activeTypes.includes(type);
    const count = typeCounts[type];
    return <button type="button" className={`${searchTypeClass(type)}${selected ? " active" : ""}`} aria-pressed={selected} onClick={() => toggleType(type)} key={type}>
      <span aria-hidden="true">{SEARCH_GROUP_ICONS[type]}</span>
      <div><b>{SEARCH_GROUP_LABELS[type]}</b><small>{count} {count === 1 ? "result" : "results"}</small></div>
    </button>;
  };

  // A search counts as "filed" once it led somewhere: opening a result remembers the query.
  const openResult = (result: SearchResult) => { recentSearches.remember(draftQuery); navigate(result.route); };
  const markTerm = draftQuery.trim();

  return <main className="search-page shell page-shell" aria-labelledby="dojo-search-title"><PfScreen>
    <header className={`search-page-hero paper-stack${normalizedQuery.length >= 2 ? " is-searching" : ""}`}>
      <div className="search-page-heading">
        <div>
          <span className="eyebrow">Dojo search desk</span>
          <h1 id="dojo-search-title"><span className="sr-only">Search: </span>Find it. File it. Fight about it.</h1>
          <p>Search the whole dojo from one index: cards, canonical rules and the Field Manual: terms, rewards, rulings and house rules.</p>
        </div>
        <SearchPaperArt />
      </div>
      <label className="search-page-input" htmlFor="dojo-search-page-input">
        <span>Search cards, rules and the Field Manual</span>
        <div><b aria-hidden="true">⌕</b><input id="dojo-search-page-input" ref={searchInput} value={draftQuery} onChange={(event) => updateQuery(event.target.value)} placeholder="Card, rule, term, ruling…" /></div>
      </label>
    </header>
    <ReturnToMatch />

    {normalizedQuery.length < 2 ? <SearchPrompt recent={recentSearches.recent} onSearch={updateQuery} onShred={recentSearches.clear} />
      : results.length === 0 ? <NoResults query={draftQuery.trim()} onSearch={updateQuery} onClear={() => { updateQuery(""); searchInput.current?.focus(); }} /> : <>
      <aside className="search-page-summary paper-stack" aria-label="Search result filters">
        <div className="search-dashboard-total" aria-live="polite">
          <span>On the desk</span>
          <strong>{filteredResults.length}</strong>
          <small>{filteredResults.length === results.length ? `${results.length} matches` : `of ${results.length} matches`}</small>
        </div>

        <div className="search-dashboard-filter-heading">
          <span>Filter the pile</span>
          <button type="button" className={allFiltersActive ? "active" : ""} onClick={() => setActiveTypes([...SEARCH_GROUP_ORDER])}>All</button>
        </div>

        <div className="search-dashboard-filters">{matchingTypes.map(filterButton)}</div>
        {emptyTypes.length > 0 && <details className="search-empty-filters">
          <summary>More filters <small>{emptyTypes.length} without matches</small></summary>
          <div className="search-dashboard-filters">{emptyTypes.map(filterButton)}</div>
        </details>}
      </aside>

      <section className="search-page-results" aria-label={`Search results for ${draftQuery.trim()}`}>
        <header className="search-results-heading">
          <div><span className="eyebrow">Search results</span><h2>“{draftQuery.trim()}”</h2></div>
          <strong aria-live="polite">{shownResults}{shownResults < filteredResults.length ? ` of ${filteredResults.length}` : ""} shown</strong>
        </header>

        {groups.length > 0 ? groups.map((group) => <section className={`search-result-group ${searchTypeClass(group.type)}`} aria-labelledby={searchGroupId(group.type)} key={group.type}>
          <header>
            <div><span aria-hidden="true">{SEARCH_GROUP_ICONS[group.type]}</span><div><h3 id={searchGroupId(group.type)}>{SEARCH_GROUP_LABELS[group.type]}</h3><p>{SEARCH_GROUP_NOTES[group.type]}</p></div></div>
            <strong>{group.results.length}</strong>
          </header>
          <div className="search-result-list">
            {group.results.slice(0, shownOf(group.type, group.results.length)).map((result) => <button type="button" className="search-result-card paper-stack interactive-paper" onClick={() => openResult(result)} key={`${result.type}-${result.title}-${result.detail}`}>
              <span className="search-result-kind">{SEARCH_GROUP_LABELS[result.type]}</span>
              <div><h4><Highlighted text={result.title} query={markTerm} /></h4><p><Highlighted text={result.detail} query={markTerm} /></p>
                {phone && isExactManual(result) && result.body && <p className="search-result-definition">{result.body}</p>}
              </div>
              <span className="search-result-open" aria-hidden="true">→</span>
            </button>)}
          </div>
          {shownOf(group.type, group.results.length) < group.results.length && <button type="button" className="search-group-more" onClick={() => setOpened((now) => [...now, group.type])}>
            Show all {group.results.length} {SEARCH_GROUP_LABELS[group.type].toLowerCase()}
          </button>}
        </section>) : <div className="search-page-empty paper-stack"><h2>No active result categories.</h2><p>Turn a filter back on or choose All.</p></div>}
      </section>
    </>}
  </PfScreen></main>;
}
