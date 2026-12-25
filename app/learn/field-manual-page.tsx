// The Field Manual page (#manual/<tab>/<entry>; docs/design/pages/pages-plan.md M4-M6). One reference folder with one
// search box and six folders: Terms · House rules · Rulings · Rewards · On the mat · Modes, as tabs on wide screens and
// as one vertical accordion on phones (W2-22). Each tab opens on its one
// thing (an index of chips, a pay table, the Two-Minute Table Judge), and every entry opens as a sheet with its own
// address, so Back closes it. Every word and number
// comes from app/learn/field-manual.ts; nothing here is copy of its own beyond the page's labels.
import { CoffeeLink } from "../platform/support-links";
import { SUPPORT_URL } from "../platform/support";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TABLE_JUDGE_STEPS } from "../cards/canonical-presentation";
import { FileSheet, OpenTheFile } from "../ui/file-sheet";
import { FACTS, isManualTab, levelCountRows, manualEntry, MANUAL_TABS, MODE_JOBS, matchPayRows, paragraphsOf, searchManual, tabEntries, tabTopics, type ManualEntry, type ManualTab } from "./field-manual";
import { PageTabs, type PageTab } from "../ui/page-tabs";
import { usePaperToast } from "../ui/paper-toast-context";
import { navigate, replaceRoute, serializeRoute } from "../shell/routing";
import { PLACES, placeById, placeRoute } from "../shell/site-navigation";
import { TermScope } from "../ui/term";
import { useMediaQuery } from "../ui/use-media-query";
import { ReturnToMatch, SearchAllReferences } from "./reference-links";
import "./field-manual-page.css";
import { usePfScreen } from "../ui/pf-screen";
import { ManualScreen } from "./field-manual-screen";
import { softFailure } from "../platform/soft-failure.ts";

/** A tab's hint counts its entries. */
const tabHint = (count: number) => `${count} ${count === 1 ? "entry" : "entries"}`;
const TABS: PageTab<ManualTab>[] = MANUAL_TABS.map((tab) => ({ id: tab.id, label: tab.label, hint: tabHint(tabEntries(tab.id).length) }));
const tabLabel = (tab: ManualTab) => MANUAL_TABS.find((entry) => entry.id === tab)?.label ?? "";
const SEARCH_PAGE_SIZE = 30;

export default function FieldManualPage({ tab: routeTab, entry: routeEntry, part }: { tab?: string; entry?: string; part?: string }) {
  const named = manualEntry(routeEntry);
  const tab: ManualTab = named?.tab ?? (isManualTab(routeTab) ? routeTab : "terms");
  // On a phone held upright the Manual is one screen (app/learn/field-manual-screen.tsx), its folders the accordion.
  const screen = usePfScreen();
  const compact = useMediaQuery("(max-width: 600px)") || screen;
  // An old link that named a search rather than an entry (#rulings/official/<words>) lands as that search.
  const [query, setQuery] = useState(() => (routeEntry && !named ? routeEntry.replace(/-/g, " ") : ""));
  const results = useMemo(() => searchManual(query), [query]);
  // Opening an entry from the page pushes its address, so Back closes the sheet; one opened by a link replaces it.
  const pushed = useRef(false);
  const open = (entry: ManualEntry) => { pushed.current = true; navigate({ page: "manual", tab: entry.tab, entry: entry.id }); };
  const close = () => {
    if (pushed.current) { pushed.current = false; window.history.back(); return; }
    // Opened by a link: nothing to go back to, so the list shows the entry's row and focus lands on it.
    const id = named?.id;
    replaceRoute({ page: "manual", tab });
    if (id) requestAnimationFrame(() => returnToRow(id));
  };
  useEffect(() => { if (!routeEntry) pushed.current = false; }, [routeEntry]);

  const search = <>
    <label className="search-box manual-search"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search: Merit, Tempo, Guard…" aria-label="Search the Field Manual" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear the search">×</button>}</label>
    <div className="reference-lookup-actions"><SearchAllReferences query={query} /><ReturnToMatch /></div>
  </>;
  const folders = query.trim() ? <SearchResults key={query.trim()} query={query} results={results} onOpen={open} />
    : compact ? <ManualAccordion tab={tab} onOpen={open} />
    : <PageTabs id="manual" label="Field Manual tabs" tabs={TABS} value={tab} onChange={() => undefined} route={(next) => ({ page: "manual", tab: next })} pager sticky className="manual-folder">
      <FolderBody tab={tab} onOpen={open} fold={false} />
    </PageTabs>;
  return <main className="page-shell shell manual-page" aria-labelledby="manual-title">
    {screen ? <ManualScreen search={search}>{folders}<AboutTheDojo /></ManualScreen> : <>
      <header className="manual-head">
        <span className="eyebrow">Department reference</span>
        <h1 id="manual-title">Field Manual</h1>
        <p>Every word the game uses, filed in one folder.</p>
        {search}
      </header>
      {folders}
      <AboutTheDojo />
    </>}
    <EntrySheet entry={named} part={part} onOpen={(entry) => replaceRoute({ page: "manual", tab: entry.tab, entry: entry.id })} onClose={close} />
  </main>;
}

/** Who makes the game, and a way to buy the dojo a coffee, where a support link is set. */
function AboutTheDojo() {
  if (!SUPPORT_URL) return null;
  return <aside className="manual-about" aria-labelledby="manual-about-title" id="support">
    <h2 id="manual-about-title">About Dojo Deckbuilder</h2>
    <p>Dojo Deckbuilder is free to play, with no tracking. If it made your day, you can buy the dojo a coffee.</p>
    <CoffeeLink variant="manual" />
  </aside>;
}

type Opens = { onOpen: (entry: ManualEntry) => void };

/** One folder's contents: the same on a tab (wide screens) and inside an accordion fold (phones). */
function FolderBody({ tab, onOpen, fold }: Opens & { tab: ManualTab; fold: boolean }) {
  return <TermScope>{tab === "terms" ? <TermsTab onOpen={onOpen} fold={fold} />
    : tab === "house" ? <HouseTab onOpen={onOpen} />
    : tab === "rulings" ? <RulingsTab onOpen={onOpen} />
    : tab === "rewards" ? <RewardsTab onOpen={onOpen} />
    : tab === "mat" ? <MatTab onOpen={onOpen} />
    : <ModesTab onOpen={onOpen} />}</TermScope>;
}

/**
 * Phones (W2-22): the six folders as one vertical accordion under the page's one search. A fold is a native
 * `details` in one named group, so opening one closes the others, and it is keyboard- and screen-reader-ready as is.
 * The open fold is the address's tab (#manual/<tab>): opening another replaces the address, so Back leaves the page.
 * Only the open folder renders its entries.
 */
function ManualAccordion({ tab, onOpen }: Opens & { tab: ManualTab }) {
  return <div className="manual-accordion">{TABS.map((entry) => <details key={entry.id} name="manual-folders" className="manual-fold" open={entry.id === tab} onToggle={(event) => {
    if (event.currentTarget.open && entry.id !== tab) replaceRoute({ page: "manual", tab: entry.id });
  }}>
    <summary><b>{entry.label}</b><small>{entry.hint}</small></summary>
    {entry.id === tab && <FolderBody tab={entry.id} onOpen={onOpen} fold />}
  </details>)}</div>;
}

function SearchResults({ query, results, onOpen }: Opens & { query: string; results: ManualEntry[] }) {
  const [limit, setLimit] = useState(SEARCH_PAGE_SIZE);
  const rows = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<number | null>(null);
  const shown = Math.min(limit, results.length);
  const remaining = results.length - shown;
  const showMore = () => { nextFocus.current = shown; setLimit(limit + SEARCH_PAGE_SIZE); };
  useEffect(() => {
    if (nextFocus.current === null) return;
    (rows.current?.children[nextFocus.current] as HTMLElement | undefined)?.focus();
    nextFocus.current = null;
  }, [limit]);
  return <section className="manual-results" aria-labelledby="manual-results-title">
    <h2 id="manual-results-title" className="manual-section-label" role="status">{results.length ? `${remaining ? `${shown} of ` : ""}${results.length} ${results.length === 1 ? "entry" : "entries"} for “${query.trim()}”` : `Nothing filed under “${query.trim()}”`}</h2>
    <div ref={rows} className="manual-rows">{results.slice(0, shown).map((entry) => <EntryRow key={entry.id} entry={entry} where onOpen={onOpen} />)}</div>
    {remaining > 0 && <button type="button" className="button ghost" onClick={showMore}>Show {Math.min(remaining, SEARCH_PAGE_SIZE)} more</button>}
  </section>;
}

/** An entry as a row: its name, the line that says what it is, and its tab when it comes from a search. */
/** After a linked entry's sheet closes: its row (or chip) in the list, scrolled into view and focused. */
function returnToRow(id: string) {
  const row = document.querySelector<HTMLElement>(`.manual-page [data-manual-entry="${CSS.escape(id)}"]`);
  if (!row) return;
  row.closest("details")?.setAttribute("open", "");
  row.scrollIntoView({ block: "center", behavior: "auto" });
  row.focus({ preventScroll: true });
}

function EntryRow({ entry, where = false, line, onOpen }: Opens & { entry: ManualEntry; where?: boolean; line?: string }) {
  return <button type="button" className="manual-row" onClick={() => onOpen(entry)} aria-haspopup="dialog" data-manual-entry={entry.id}>
    <span><b>{entry.term}</b><small>{where && `${tabLabel(entry.tab)} · `}{line ?? entry.gist}</small></span>
    <i aria-hidden="true">›</i>
  </button>;
}

/** A topic's entries as chips. On a phone (`fold`) each topic is a fold, the first open, so the index is a list of
 *  topics with counts rather than three screens of chips (it measured 3.1 screens at 360px against reference's 2.5). */
function ChipIndex({ tab, onOpen, definitions = false, fold = false }: Opens & { tab: ManualTab; definitions?: boolean; fold?: boolean }) {
  return <>{tabTopics(tab).map((group, index) => {
    const label = <h2 className="manual-section-label">{group.topic} <small>{group.entries.length}</small></h2>;
    const entries = definitions ? <div className="manual-rows">{group.entries.map((entry) => <EntryRow key={entry.id} entry={entry} onOpen={onOpen} />)}</div>
      : <div className="manual-chips">{group.entries.map((entry) => <button key={entry.id} type="button" className="manual-chip" onClick={() => onOpen(entry)} aria-haspopup="dialog" data-manual-entry={entry.id}>{entry.term}</button>)}</div>;
    return fold ? <details key={group.topic} className="manual-topic is-fold" open={index === 0}><summary>{label}</summary>{entries}</details>
      : <section key={group.topic} className="manual-topic" aria-label={group.topic}>{label}{entries}</section>;
  })}</>;
}

function TermsTab({ onOpen, fold }: Opens & { fold: boolean }) {
  const [definitions, showDefinitions] = useState(false);
  return <>
    <p className="manual-lede">The rules words, filed by topic. Tap one for its meaning.</p>
    <button className="button ghost" type="button" aria-pressed={definitions} onClick={() => showDefinitions(!definitions)}>Show short definitions</button>
    <ChipIndex tab="terms" onOpen={onOpen} definitions={definitions} fold={fold} />
  </>;
}

function HouseTab({ onOpen }: Opens) {
  const play = placeById("playtest");
  return <>
    <p className="manual-lede">Optional variants: off unless you pick them in Play, step 3. Printed cards and the official rules stay as they are.</p>
    <div className="manual-rows">{tabEntries("house").map((entry) => <EntryRow key={entry.id} entry={entry} onOpen={onOpen} />)}</div>
    {play && <OpenTheFile onOpen={() => navigate(placeRoute(play))} note="Step 3 lists the house rules a table can use">Pick house rules in Play</OpenTheFile>}
  </>;
}

function RulingsTab({ onOpen }: Opens) {
  const [topic, setTopic] = useState<string | null>(null);
  const groups = tabTopics("rulings");
  const shown = groups.find((group) => group.topic === topic);
  return <>
    <section className="manual-paper is-lead" aria-labelledby="manual-judge-title">
      <h2 id="manual-judge-title">The Two-Minute Table Judge</h2>
      <ol className="manual-judge">{TABLE_JUDGE_STEPS.map((step) => <li key={step}>{step}</li>)}</ol>
    </section>
    <h2 className="manual-section-label">Official rulings by topic <small>{tabEntries("rulings").length}</small></h2>
    <div className="manual-rows">{groups.map((group) => <button key={group.topic} type="button" className="manual-row" onClick={() => setTopic(group.topic)} aria-haspopup="dialog">
      <span><b>{group.topic}</b><small>{group.entries.length} {group.entries.length === 1 ? "ruling" : "rulings"}</small></span><i aria-hidden="true">›</i>
    </button>)}</div>
    <FileSheet open={Boolean(shown)} onClose={() => setTopic(null)} eyebrow="Field Manual · Rulings" title={shown?.topic ?? ""}>
      {shown?.entries.map((entry) => <details key={entry.id} className="manual-ruling"><summary><b>{entry.term}</b><small>{entry.note}</small></summary>{paragraphsOf(entry.meaning).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}<button type="button" className="text-link" onClick={() => { setTopic(null); onOpen(entry); }}>Open the ruling <span aria-hidden="true">›</span></button></details>)}
    </FileSheet>
  </>;
}

function RewardsTab({ onOpen }: Opens) {
  return <>
    <section className="manual-paper is-lead" aria-labelledby="manual-pays-title">
      <h2 id="manual-pays-title">What a match pays</h2>
      <table className="manual-table"><tbody>{matchPayRows().map((row) => <tr key={row.when}><th scope="row">{row.when}</th><td>{row.pays}</td></tr>)}</tbody></table>
      <p className="manual-chain"><b>Merit</b> › Clearance Level › Diploma · <b>{FACTS.stubsPerTicket} stubs</b> › a Booster Ticket › a booster</p>
    </section>
    <section className="manual-paper" aria-labelledby="manual-level-title">
      <h2 id="manual-level-title">What counts toward your level</h2>
      <table className="manual-table"><tbody>{levelCountRows().map((row) => <tr key={row.when}><th scope="row">{row.when}</th><td>{row.counts}</td></tr>)}</tbody></table>
    </section>
    <ChipIndex tab="rewards" onOpen={onOpen} />
  </>;
}

function MatTab({ onOpen }: Opens) {
  return <>
    <p className="manual-lede">The words on the mat and the auto battle. The Auto styles are how the bot plays for you.</p>
    {tabTopics("mat").map((group) => <section key={group.topic} className="manual-topic" aria-label={group.topic}>
      <h2 className="manual-section-label">{group.topic}</h2>
      <div className="manual-rows">{group.entries.map((entry) => <EntryRow key={entry.id} entry={entry} line={entry.source === "style" ? `Auto style · ${entry.gist}` : undefined} onOpen={onOpen} />)}</div>
    </section>)}
  </>;
}

function ModesTab({ onOpen }: Opens) {
  return <>
    <section className="manual-paper is-lead" aria-labelledby="manual-jobs-title">
      <h2 id="manual-jobs-title">Four jobs</h2>
      <ol className="manual-jobs">{MODE_JOBS.map((job) => <li key={job.id} className="manual-job">
        <h3>{job.label}</h3>
        <p>{job.line}</p>
      </li>)}</ol>
    </section>
    <p className="manual-lede">Every way to play, and what it pays.</p>
    {tabTopics("modes").map((group) => <section key={group.topic} className="manual-topic" aria-label={group.topic}>
      <h2 className="manual-section-label">{group.topic}</h2>
      <div className="manual-rows">{group.entries.map((entry) => <EntryRow key={entry.id} entry={entry} line={entry.note} onOpen={onOpen} />)}</div>
    </section>)}
  </>;
}

/**
 * The part a link named (#manual/rewards/merit/timesheet): its paragraph, marked and scrolled to the sheet's top before
 * the sheet is painted, so the reader never sees it land a frame late. In a sheet already open the scroll runs before
 * paint (a layout effect). A sheet opening with it waits for its dialog to open (FileSheet does that in its own effect,
 * which runs first) and scrolls at once, in the same task, ahead of the sheet's first paint. Always an instant jump, never
 * a smooth scroll, so it is the same under reduced motion.
 */
function useOpenPart(entry: ManualEntry | null, part: string | undefined) {
  const named = entry?.parts?.find((each) => each.id === part) ?? null;
  const ref = useRef<HTMLParagraphElement>(null);
  const showPart = () => ref.current?.scrollIntoView({ block: "start", behavior: "instant" });
  useLayoutEffect(() => { if (named && ref.current?.closest("dialog")?.open) showPart(); }, [named]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (named) showPart(); }, [named]); // eslint-disable-line react-hooks/exhaustive-deps
  return { named, ref };
}

/** One entry, in a sheet: the meaning, its notes, where it shows up, what to read next, and a link to copy. */
function EntrySheet({ entry, part, onOpen, onClose }: Opens & { entry: ManualEntry | null; part?: string; onClose: () => void }) {
  const opened = useOpenPart(entry, part);
  const toast = usePaperToast();
  const related = (entry?.related ?? []).map((id) => manualEntry(id)).filter((item): item is ManualEntry => Boolean(item));
  const seen = (entry?.seen ?? []).map((id) => placeById(id)).filter((place): place is NonNullable<ReturnType<typeof placeById>> => Boolean(place));
  const modePlace = entry?.mode ? PLACES.find((place) => place.mode === entry.mode) ?? null : null;
  const copy = async () => {
    if (!entry) return;
    const url = `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "manual", tab: entry.tab, entry: entry.id, ...(opened.named ? { part: opened.named.id } : {}) })}`;
    try { await navigator.clipboard.writeText(url); toast({ kind: "success", eyebrow: "Field Manual", title: "Link copied", message: entry.term, duration: 2400 }); }
    catch (error) { softFailure("manual-copy-link", error); toast({ kind: "note", eyebrow: "Copy this link", title: entry.term, message: url, duration: 6000 }); }
  };
  return <FileSheet open={Boolean(entry)} onClose={onClose} backCloses={false} eyebrow={entry ? `Field Manual · ${tabLabel(entry.tab)} · ${entry.topic}` : ""} title={entry?.term ?? ""}
    foot={<>{modePlace && <button type="button" className="button primary" onClick={() => navigate(placeRoute(modePlace))}>Go to {modePlace.label}</button>}<button type="button" className="button ghost" onClick={() => void copy()}>Copy link</button></>}>
    {entry && <TermScope>
      {paragraphsOf(entry.meaning).map((paragraph) => {
        const isPart = opened.named !== null && paragraph.startsWith(opened.named.starts);
        return <p key={paragraph} ref={isPart ? opened.ref : undefined} className={`manual-meaning${isPart ? " is-part" : ""}`}>{isPart && <b className="manual-part-name">{opened.named?.term}</b>}{paragraph}</p>;
      })}
      {entry.source === "mode" && entry.note && <p className="manual-note"><b>Pays</b> {entry.note}</p>}
      {entry.source !== "mode" && entry.note && <p className="manual-note">{entry.note}</p>}
      {entry.source === "house" && <p className="manual-note">A house rule: off unless picked in Play, step 3.</p>}
      {seen.length > 0 && <div className="manual-links"><span>Where it shows up</span><div>{seen.map((place) => <button key={place.id} type="button" className="manual-chip" onClick={() => navigate(placeRoute(place))}>{place.label}</button>)}</div></div>}
      {related.length > 0 && <div className="manual-links"><span>See also</span><div>{related.map((item) => <button key={item.id} type="button" className="manual-chip" onClick={() => onOpen(item)}>{item.term}</button>)}</div></div>}
    </TermScope>}
  </FileSheet>;
}
