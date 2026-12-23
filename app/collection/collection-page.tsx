// The Collection: the Pack Counter (the one place packs are opened), the Supply Cabinet, your card series as binder
// pages, your Clearance Level and its track, the fighters and Bosses still locked, and how Merit is
// earned (docs/collection-packs-plan.md). Presentation only: every number comes from the career store and the data.
// The page owns the folder and its tabs; the Dojo Record is app/collection/collection-record.tsx (the renamed-cards
// list opens from that tab) and the Unlocks tab app/collection/collection-unlocks.tsx.
import { useMemo, useState, type CSSProperties } from "react";
import { useCareerSummary } from "../career/career-ui";
import { rewardLabel } from "../career/career-labels";
import { careerStore, economy } from "../career/career";
import { useCareer } from "../career/use-career";
import { navigate, replaceRoute } from "../shell/routing";
import { collectedSeries, collectionSeriesName, RecentCards, useCollectionFaces } from "./collection-shelf";
import { CollectionRecord, LevelTrack } from "./collection-record";
import { CollectionUnlocks, useUnlocks } from "./collection-unlocks";
import { unlocksTabNote } from "./next-unlock";
import { PackCounter } from "./pack-counter";
import { SeriesBinder } from "./series-binder";
import { SupplyCabinet } from "../story/supply-cabinet";
import { ReprintedCardsLink } from "../cards/reprinted-cards";
import "./collection-page.css";
import { DiplomaWall, Wardrobe } from "./wardrobe";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import { SeriesScreen } from "./series-screen";
import { FoilDrawDesk } from "./foil-draw";
import { cashLabel, shop } from "./shop";
import { Term } from "../ui/term";
import { useMediaQuery } from "../ui/use-media-query";

type CollectionTab = "packs" | "supply" | "record" | "unlocks" | "cards" | "wardrobe";
// One folder, one tab at a time (docs/design/pages/pages-plan.md, M10): the Pack Counter first, then the Supply Cabinet
// and its foil desk, your Dojo Record (with how Merit is earned one tap away), what unlocks next, your card series and
// the Wardrobe with Diplomas. The tab notes say where you stand.
const COLLECTION_TAB_IDS: CollectionTab[] = ["packs", "supply", "record", "unlocks", "cards", "wardrobe"];
const COLLECTION_TAB_LABELS: Record<CollectionTab, string> = { packs: "Packs", supply: "Supply", record: "Record", unlocks: "Unlocks", cards: "Series", wardrobe: "Wardrobe" };
const BLANK_TABS: PageTab<CollectionTab>[] = COLLECTION_TAB_IDS.map((id) => ({ id, label: COLLECTION_TAB_LABELS[id] }));

type CareerSummary = NonNullable<ReturnType<typeof useCareerSummary>>;
type CareerState = NonNullable<ReturnType<typeof useCareer>["state"]>;
type SeriesEntry = ReturnType<typeof collectedSeries>[number];
type SeriesCount = { filed: number; inSeries: number };
type CollectionFaces = ReturnType<typeof useCollectionFaces>;

/** Cards filed across the shown series, and how many the series hold. */
const seriesCount = (series: SeriesEntry[]): SeriesCount => ({
  filed: series.reduce((total, entry) => total + entry.owned, 0),
  inSeries: series.reduce((total, entry) => total + entry.total, 0),
});

/** The note under each tab's label: where you stand. */
function tabHints(summary: CareerSummary, state: CareerState, unlocksNote: string, { filed, inSeries }: SeriesCount): Record<CollectionTab, string> {
  return {
    packs: summary.tickets ? `${summary.tickets} ${summary.tickets === 1 ? "ticket" : "tickets"}` : "No tickets",
    supply: summary.readOnly ? "Foil desk" : cashLabel(shop.balance(state).left),
    record: `Level ${summary.level}`,
    unlocks: unlocksNote,
    cards: `${filed} of ${inSeries} filed`,
    wardrobe: summary.diploma,
  };
}

/** No career on this device (storage off) or an unlock-everything build: a note and the way to the cards. */
function CollectionUnavailable() {
  return <main className="page-shell shell collection-page" aria-labelledby="collection-title">
    <header className="collection-heading"><h1 id="collection-title">Collection</h1></header>
    <section className="collection-note" aria-label="Dojo record"><p>{economy.unlockEverything ? "Everything is unlocked in this build. Play any card, fighter or Boss." : "Turn on site storage to save your Dojo Record, Merit and Booster Tickets."}</p><button type="button" className="button ghost" onClick={() => navigate({ page: "cards" })}>Browse all cards <span aria-hidden="true">→</span></button></section>
  </main>;
}

/** The collector score, explained on a tap: a hover-only tooltip did nothing on touch (design study W1-29). */
function CollectorScore({ score }: { score: number }) {
  return <details className="collection-score"><summary>Collector score <b>{score.toLocaleString()}</b></summary><small>Every card you collect, every foil, every finished series and every fighter adds to it.</small></details>;
}

function CollectionHeading({ level, score, onShowEarning }: { level: number; score: number; onShowEarning: () => void }) {
  return <header className="collection-heading">
    <h1 id="collection-title">Collection</h1>
    <span><span className="collection-level"><Term id="clearance-level">Clearance Level {level}</Term></span><CollectorScore score={score} /></span>
    <button type="button" className="text-link collection-earn-link" onClick={onShowEarning}><span className="collection-earn-long">How </span>Merit<span className="collection-earn-long"> is earned</span> <span aria-hidden="true">›</span></button>
  </header>;
}

/** The Packs tab: the Open Dojo note, the Pack Counter and the cards filed lately (behind More on phones). */
function PacksTab({ series, state, readOnly, phone, faces, seriesId }: { series: SeriesEntry[]; state: CareerState; readOnly: boolean; phone: boolean; faces: CollectionFaces; seriesId?: string }) {
  return <>
    {state.openDojo && <aside className="collection-note" role="note"><p><b>Open Dojo is on.</b> The full catalog is on loan and matches pay nothing. Your record is safe.</p><button type="button" className="button ghost" onClick={() => careerStore.setOpenDojo(false)}>Back to My Collection</button></aside>}
    <PackCounter series={series} state={state} readOnly={readOnly} seriesId={seriesId} after={<>
      {phone
        ? <details className="collection-more"><summary>More <small>Recently collected</small></summary><RecentCards opened={state.opened} faces={faces} /></details>
        : <RecentCards opened={state.opened} faces={faces} />}
      <button type="button" className="button ghost collection-browse" onClick={() => navigate({ page: "cards" })}>Browse all cards <span aria-hidden="true">→</span></button>
    </>} />
  </>;
}

/** The Series tab: one button per series, and the chosen series' binder page. */
function SeriesTab({ series, chosen, tally, state, onChoose }: { series: SeriesEntry[]; chosen: SeriesEntry | undefined; tally: SeriesCount; state: CareerState; onChoose: (id: string) => void }) {
  const screen = usePfScreen();
  if (screen && chosen) return <SeriesScreen series={series} chosen={chosen} state={state} onChoose={onChoose} />;
  return <>
    <section className="collection-block" aria-labelledby="series-title">
      <header><span className="eyebrow">{tally.filed} of {tally.inSeries} series cards collected</span><h2 id="series-title">Card series</h2><p>Booster packs hold up to five cards you have not collected yet. Finishing a series pays every time: its rewards, and confetti. Choose a series to open its binder page.</p></header>
      <div className="series-grid" data-pager-ignore="">
        {series.map((entry) => <button type="button" key={entry.id} aria-pressed={entry.id === chosen?.id} onClick={() => onChoose(entry.id)} className={`series-card${entry.unlocked ? "" : " is-locked"}${entry.complete ? " is-complete" : ""}${entry.look ? " has-look" : ""}`} style={entry.look ? ({ "--series-tape": entry.look.tape } as CSSProperties) : undefined}>
          <h3>{collectionSeriesName(entry.name)}</h3>
          <div className="series-bar" role="img" aria-label={`${entry.owned} of ${entry.total} cards`}><i style={{ width: `${entry.total ? Math.round((entry.owned / entry.total) * 100) : 0}%` }} /></div>
          <p><b>{entry.owned}/{entry.total}</b> {entry.complete ? "· complete" : entry.unlocked ? "· open" : `· opens at Clearance Level ${entry.unlockLevel}`}</p>
          {entry.completionReward && <small>Complete: {rewardLabel(entry.completionReward)}</small>}
        </button>)}
      </div>
    </section>
    {chosen && <SeriesBinder key={chosen.id} series={chosen} state={state} preview />}
  </>;
}

export default function CollectionPage({ routeTab, seriesId }: { routeTab?: string; seriesId?: string }) {
  const career = useCareer();
  const summary = useCareerSummary();
  // Phones fold the recent cards behind one More row, so the Pack Counter tab is the counter (owner call LP-3).
  const phone = useMediaQuery("(max-width: 760px)");
  const state = career.state;
  const roster = useMemo(() => (state ? economy.unlockedRoster(state) : null), [state]);
  const unlocks = useUnlocks(roster);
  const series = useMemo(() => (state ? economy.seriesStatus(state) : []), [state]);
  const [tab, setTab] = usePageTab(BLANK_TABS, "paper-fu-collection-tab", BLANK_TABS.find((entry) => entry.id === routeTab)?.id);
  const tabRoute = (next: CollectionTab) => ({ page: "collection" as const, tab: next });
  /** A turn from inside a tab (To the Pack Counter, How Merit is earned) also moves the address. */
  const chooseTab = (next: CollectionTab) => { setTab(next); replaceRoute(tabRoute(next)); };
  // "How Merit is earned" opens from the page head in one tap: it turns to the Dojo Record and unfolds the table there.
  const [earnOpen, setEarnOpen] = useState(false);
  const showEarning = () => { chooseTab("record"); setEarnOpen(true); window.requestAnimationFrame(() => { const table = document.getElementById("merit-earned"); table?.scrollIntoView({ block: "start", behavior: "auto" }); table?.querySelector("summary")?.focus({ preventScroll: true }); }); };
  const [showAllUnlocks, setShowAllUnlocks] = useState(false);
  const [showAllLevels, setShowAllLevels] = useState(false);
  const [binderId, setBinderId] = useState<string | null>(null);
  const faces = useCollectionFaces();
  const score = useMemo(() => (state ? economy.collectionScore(state).total : 0), [state]);

  if (!summary || !state) return <CollectionUnavailable />;

  const shownSeries = collectedSeries(series);
  const binderSeries = shownSeries.find((entry) => entry.id === binderId) ?? shownSeries.find((entry) => entry.unlocked && !entry.complete) ?? shownSeries[0];
  const tally = seriesCount(shownSeries);
  const hints = tabHints(summary, state, unlocksTabNote(unlocks), tally);
  const tabs: PageTab<CollectionTab>[] = BLANK_TABS.map((entry) => ({ ...entry, hint: hints[entry.id] }));

  return <main className="page-shell shell collection-page" aria-labelledby="collection-title">
    <CollectionHeading level={summary.level} score={score} onShowEarning={showEarning} />
    <PageTabs id="collection" label="Collection" tabs={tabs} value={tab} onChange={setTab} route={tabRoute} sticky className="collection-folder">
      {tab === "packs" && <PacksTab series={shownSeries} state={state} readOnly={summary.readOnly} phone={phone} faces={faces} seriesId={seriesId} />}
      {/* Upright phones: Supply, the Dojo Record and Unlocks are each one screen under the folder tabs (APP-FEEL): the tab
          scrolls in the screen's body and the page stays still. Their actions live in their panels, so no action row. */}
      {tab === "supply" && <PfScreen className="collection-tab-screen">
        {!summary.readOnly && <SupplyCabinet state={state} />}
        <FoilDrawDesk />
      </PfScreen>}
      {tab === "record" && <PfScreen className="collection-tab-screen">
        <CollectionRecord summary={summary} state={state} earnOpen={earnOpen} onEarnToggle={setEarnOpen} onPackCounter={() => chooseTab("packs")} />
        <ReprintedCardsLink className="collection-earn-link" />
        <LevelTrack summary={summary} showAllLevels={showAllLevels} onShowAll={setShowAllLevels} />
      </PfScreen>}
      {tab === "unlocks" && <PfScreen className="collection-tab-screen">
        <CollectionUnlocks unlocks={unlocks} showAllUnlocks={showAllUnlocks} onShowAll={setShowAllUnlocks} />
      </PfScreen>}
      {tab === "cards" && <SeriesTab series={shownSeries} chosen={binderSeries} tally={tally} state={state} onChoose={setBinderId} />}
      {tab === "wardrobe" && <>
        <Wardrobe level={summary.position} />
        <DiplomaWall level={summary.level} inSheet />
      </>}
    </PageTabs>
  </main>;
}
