// The Desk (docs/design/nav-shell/plan.md, M4): the one full-screen menu, opened by the Desk tab (or the
// top bar's search, "/" and Ctrl/Cmd+K). Search first; then "pick up where you left off"; then four drawers (Play,
// Office, Collect, Learn) of art tiles from the one place list; then the Clearance strip. On phones and tablets the
// drawers are tabs you swipe between; on desktop all four sit side by side.
//
// It is a non-modal dialog: the page behind it is inert, the bar stays live so the Desk tab closes it again. Escape
// clears the search, then closes; focus goes back to whatever opened it.
import { CoffeeLink } from "../platform/support-links";
import { deskSearchStatus } from "./desk-search-status";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { CareerSummary } from "../career/career-summary";
/** Where the Clearance bar leads, in the words its fill measures: the next level, or past the last one the next bonus (never "Level 31"). */
const goalOf = (summary: CareerSummary) => (summary.progress.maxed ? "the next bonus" : `Level ${summary.level + 1}`);
import { fighterPortraitUrl } from "../mat/fighter-art";
import { drawerContent, drawerHint, sealedResult, visibleDrawers, type DrawerContent, type SealOf } from "./desk-drawers";
import { useMediaQuery } from "../ui/use-media-query";
import { PageTabs } from "../ui/page-tabs";
import { routeClick, DESK_ID } from "./shell-bar";
import { ShellIcon } from "./shell-icons";
import { TaskDot } from "../ui/task-dot";
import type { OpenTask } from "../today/open-tasks.ts";
// The search index (cards, rules, places) loads the first time someone types; the shell keeps only the light half
// (docs/performance-audit.md).
import { SEARCH_GROUP_LABELS, groupSearchResults, type SearchResult } from "./search-text";
import { COLOPHON, DESK_DRAWERS, SHELL_DESKTOP_QUERY, placeIsHere, placeRoute, type DeskDrawer, type Place } from "./site-navigation";
import { serializeRoute, type SiteRoute } from "./routing";
import { tryWrite, visitStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { openBeforeYouGo } from "../career/away-events";

import { saveKey } from "../platform/save-manifest.ts";
import { formatAmount } from "../ui/amount.ts";
/** The strip under the search: the player's own game to go back to, if there is one. */
export type DeskLive = { eyebrow: string; title: string; artUrl?: string; route: SiteRoute; introductory?: true } | null;

type Props = {
  route: SiteRoute;
  focusSearch: boolean;
  live: DeskLive;
  summary: CareerSummary | null;
  sealOf: SealOf;
  onNavigate: (route: SiteRoute) => void;
  onClose: (restoreFocus: boolean) => void;
  /** Sign-in on the ID card's back, when this build offers it ("sign in" in search finds it). */
  onSignIn?: () => void;
  /** Open work under a place id or `drawer:<id>`, for the notification dots (app/today/open-tasks.ts). */
  dots?: (key: string) => readonly OpenTask[];
};

const DRAWER_KEY = saveKey("desk-drawer");
const readDrawer = (): DeskDrawer => {
  try { const saved = visitStorage.getItem(DRAWER_KEY); if (DESK_DRAWERS.some((drawer) => drawer.id === saved)) return saved as DeskDrawer; } catch { /* storage blocked */ }
  return "play";
};

/** Words that mean the account: they find sign-in on the ID card. */
const SIGN_IN_WORDS = /^(sign|log)[ -]?in|account|sync|on file|login/i;

/** The page behind the Desk: inert while it is open, so Tab and screen readers stay on the Desk and the bar. */
const BEHIND = ".view-stage, .site-footer, .back-to-top, .live-dock";

export function Desk({ route, focusSearch, live, summary, sealOf, onNavigate, onClose, onSignIn, dots = () => [] }: Props) {
  const wide = useMediaQuery(SHELL_DESKTOP_QUERY);
  const [drawer, setDrawer] = useState<DeskDrawer>(readDrawer);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState(-1);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const contents = useMemo(() => Object.fromEntries(DESK_DRAWERS.map((entry) => [entry.id, drawerContent(entry.id, sealOf)])) as Record<DeskDrawer, DrawerContent>, [sealOf]);
  // Only drawers with something open: a locked mode is never shown while browsing (the owner, Dec 12).
  const shownDrawers = useMemo(() => visibleDrawers(sealOf), [sealOf]);
  const openDrawer = shownDrawers.some((entry) => entry.id === drawer) ? drawer : shownDrawers[0]?.id ?? "play";

  const chooseDrawer = (next: DeskDrawer) => {
    setDrawer(next);
    tryWrite(visitStorage, DRAWER_KEY, next);
  };

  // Behind the Desk: inert, and the page does not scroll under it.
  useEffect(() => {
    const behind = [...document.querySelectorAll<HTMLElement>(BEHIND)].filter((element) => !element.inert);
    behind.forEach((element) => { element.inert = true; });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { behind.forEach((element) => { element.inert = false; }); document.body.style.overflow = overflow; };
  }, []);

  // Where focus lands: the search (when asked for), else the title on desktop, else the open drawer's tab on a phone
  // (so no keyboard pops up).
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (focusSearch) searchRef.current?.focus({ preventScroll: true });
      else if (wide) titleRef.current?.focus({ preventScroll: true });
      else deskRef.current?.querySelector<HTMLElement>("[role='tab'][aria-selected='true']")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  // A sealed mode never appears in search either: its place drops out of the results until it opens.
  const [searchIndex, setSearchIndex] = useState<typeof import("./search") | null>(null);
  useEffect(() => {
    if (searchIndex || !query.trim()) return;
    let current = true;
    import("./search").then((loaded) => { if (current) setSearchIndex(loaded); }).catch((error) => softFailure("search-index-load", error));
    return () => { current = false; };
  }, [query, searchIndex]);
  const results = useMemo(() => (searchIndex && query.trim().length >= 2 ? searchIndex.searchDojo(query).filter((result) => !sealedResult(result, sealOf)).slice(0, 14) : []), [query, searchIndex, sealOf]);
  const groups = useMemo(() => groupSearchResults(results), [results]);
  const ordered = useMemo(() => groups.flatMap((group) => group.results), [groups]);
  useEffect(() => setSelection(-1), [query]);

  const go = (next: SiteRoute) => { onNavigate(next); onClose(false); };
  const choose = (result: SearchResult) => go(result.route);
  const openFullSearch = () => {
    const words = query.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (words.length >= 2) go({ page: "search", query: words });
  };

  // Escape clears the search, then closes the Desk, wherever focus is: inside it, on the bar or rail that stays live
  // beside it, or not placed yet (just after "/"). A sheet or dialog open above it handles its own Escape first.
  const escape = useRef<(event: KeyboardEvent) => void>(() => undefined);
  escape.current = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    if (query) { setQuery(""); searchRef.current?.focus(); return; }
    onClose(true);
  };
  useEffect(() => {
    const listen = (event: KeyboardEvent) => escape.current(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
  const onSearchKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && ordered.length) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setSelection((current) => (current < 0 ? (step === 1 ? 0 : ordered.length - 1) : (current + step + ordered.length) % ordered.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (selection >= 0 && ordered[selection]) choose(ordered[selection]);
      else openFullSearch();
    }
  };

  const tile = (place: Place, lead = false) => {
    const here = placeIsHere(place, route);
    const target = placeRoute(place);
    const art = place.art ? fighterPortraitUrl(place.art) : undefined;
    return <a key={place.id} className={`desk-tile${lead ? " desk-tile--lead" : ""}`} href={serializeRoute(target)} aria-current={here ? "page" : undefined} onClick={(event) => routeClick(event, () => go(target))}>
      <span className="desk-tile-paper" aria-hidden="true" />
      {here && <span className="desk-tile-tag" aria-hidden="true">You are here</span>}
      {art && <span className="desk-tile-art" aria-hidden="true"><img src={art} alt="" loading="lazy" /></span>}
      <span className="desk-tile-copy">{lead && <small className="desk-tile-go"><ShellIcon name="play" size={14} /> Play now</small>}<b>{place.label}</b><small>{place.note}</small></span><TaskDot tasks={dots(place.id)} />
    </a>;
  };
  const drawerBody = (id: DeskDrawer) => {
    const content = contents[id];
    return <>
      {content.open.length > 0 && <div className="desk-grid">{content.open.map((place) => tile(place, id === "play" && place.id === "playtest"))}</div>}
      {content.reference.length > 0 && <div className="desk-refs">{content.reference.map((place) => { const target = placeRoute(place); return <a key={place.id} className="desk-ref" href={serializeRoute(target)} aria-current={route.page === place.page ? "page" : undefined} onClick={(event) => routeClick(event, () => go(target))}><span><b>{place.label}</b><small>{place.note}</small></span><span className="desk-chev" aria-hidden="true">›</span></a>; })}</div>}
      {id === "office" && <button type="button" className="desk-ref desk-ref--button" onClick={() => { onClose(false); openBeforeYouGo(); }}><span><b>Away sparring</b><small>Choose who trains and how</small></span><span className="desk-chev" aria-hidden="true">›</span></button>}
    </>;
  };

  const searching = query.trim().length > 0;
  const tabs = shownDrawers.map((entry) => ({ id: entry.id, label: entry.label, hint: drawerHint(entry.id, contents[entry.id]), tasks: dots(`drawer:${entry.id}`) }));

  return <div ref={deskRef} id={DESK_ID} className="desk" role="dialog" aria-modal="false" aria-labelledby="desk-title">
    <div className="desk-in">
      <div className="desk-head">
        <div><span className="eyebrow">The Desk</span><h2 id="desk-title" ref={titleRef} tabIndex={-1}>Where to, Agent?</h2></div>
        <button type="button" className="desk-close" onClick={() => onClose(true)} aria-label="Close the Desk"><ShellIcon name="close" size={18} /></button>
      </div>
      <div className="desk-top">
        <label className="desk-search">
          <span className="sr-only">Search modes, cards and rules</span>
          <ShellIcon name="search" />
          <input ref={searchRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onSearchKey} placeholder="Search modes, cards, rules…" autoComplete="off" enterKeyHint="search"
            role="combobox" aria-autocomplete="list" aria-controls={resultsId} aria-expanded={ordered.length > 0} aria-activedescendant={selection >= 0 ? `${resultsId}-option-${selection}` : undefined} />
          <kbd aria-hidden="true">/</kbd>
        </label>
        {live && !searching && <a className={live.introductory ? "desk-live desk-live--intro" : "desk-live"} href={serializeRoute(live.route)} onClick={(event) => routeClick(event, () => go(live.route))}>
          {live.artUrl && <span className="desk-live-art" aria-hidden="true"><img src={live.artUrl} alt="" /></span>}
          <span className="desk-live-copy"><small>{live.eyebrow}</small><b>{live.title}</b></span><span className="desk-chev" aria-hidden="true">›</span>
        </a>}
      </div>
      <p className="sr-only" role="status">{deskSearchStatus(query, Boolean(searchIndex), ordered.length)}</p>
      <div id={resultsId} className="desk-results" role="listbox" aria-label="Search results" hidden={!searching}>
        {searching && query.trim().length < 2 && <p className="desk-empty">Keep typing: a mode, a card or a rules word.</p>}
        {searching && query.trim().length >= 2 && !searchIndex && <p className="desk-empty">Searching the cabinet…</p>}
        {searching && query.trim().length >= 2 && searchIndex && !ordered.length && !(onSignIn && SIGN_IN_WORDS.test(query.trim())) && <p className="desk-empty">Nothing on file for “{query.trim()}”. Try a mode, a card or a rules word.</p>}
        {groups.map((group) => <div key={group.type} role="group" aria-labelledby={`${resultsId}-${group.type}`} className="desk-result-group">
          <h3 id={`${resultsId}-${group.type}`}>{SEARCH_GROUP_LABELS[group.type]}</h3>
          {group.results.map((result) => { const index = ordered.indexOf(result); return <button key={`${result.type}-${result.title}-${result.detail}`} id={`${resultsId}-option-${index}`} type="button" role="option" tabIndex={-1} aria-selected={index === selection} className={index === selection ? "is-selected" : ""} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setSelection(index)} onClick={() => choose(result)}>
            <span><b>{result.title}</b><small>{result.detail}</small></span><span className="desk-chev" aria-hidden="true">›</span>
          </button>; })}
        </div>)}
        {onSignIn && SIGN_IN_WORDS.test(query.trim()) && <div role="group" aria-labelledby={`${resultsId}-file`} className="desk-result-group">
          <h3 id={`${resultsId}-file`}>Your file</h3>
          <button type="button" role="option" aria-selected={false} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => { onClose(false); onSignIn(); }}><span><b>Sign in · keep your progress safe</b><small>On the back of your ID card</small></span><span className="desk-chev" aria-hidden="true">›</span></button>
        </div>}
        {query.trim().length >= 2 && <button type="button" className="desk-all-results" onClick={openFullSearch}>See every result for “{query.trim()}” <span aria-hidden="true">→</span></button>}
      </div>
      {!searching && (wide
        ? <div className="desk-cols">{shownDrawers.map((entry) => <section key={entry.id} className="desk-col" aria-labelledby={`desk-col-${entry.id}`}><h3 id={`desk-col-${entry.id}`} className="desk-col-title">{entry.label}<small>{drawerHint(entry.id, contents[entry.id])}</small><TaskDot className="task-dot--inline" tasks={dots(`drawer:${entry.id}`)} /></h3>{drawerBody(entry.id)}</section>)}</div>
        : <PageTabs id="desk-drawers" label="Desk drawers" tabs={tabs} value={openDrawer} onChange={chooseDrawer} className="page-tabs--desk">{drawerBody(openDrawer)}</PageTabs>)}
      {!searching && summary && <div className="desk-clearance">
        <span className="shell-level-seal" aria-hidden="true">{summary.level}</span>
        <span className="desk-clearance-copy">
          <b>Clearance Level {summary.level}</b>
          {summary.progress.next !== null && <span className="shell-meter" role="img" aria-label={`${Math.round(summary.fraction * 100)}% of the way to ${goalOf(summary)}`}><i style={{ width: `${Math.round(summary.fraction * 100)}%` }} /></span>}
          <small>{summary.progress.next !== null ? `${formatAmount(summary.progress.into)} / ${formatAmount(summary.progress.span)} Merit to ${goalOf(summary)}` : `${formatAmount(summary.merit)} Merit`}</small>
        </span>
      </div>}
      {/* The game is free: a permanent, quiet way to support it (hidden while no support page is set). */}
      {!searching && <CoffeeLink variant="desk" />}
      {/* Below desktop width there is no site footer: its lines close the Desk instead. */}
      {!searching && !wide && <p className="desk-colophon"><b>Dojo Deckbuilder</b><span>{COLOPHON.motto}</span><small>{COLOPHON.filing}</small></p>}
    </div>
  </div>;
}
