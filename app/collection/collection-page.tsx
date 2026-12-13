// The Collection: the Pack Counter (the one place packs are opened), the Supply Cabinet, your card series as binder
// pages, your Clearance Level and its track, the fighters and Bosses still locked, and how Merit is
// earned (docs/collection-packs-plan.md). Presentation only: every number comes from the career store and the data.
// The page owns the folder and its tabs; the Dojo Record is app/collection/collection-record.tsx and the Unlocks tab
// app/collection/collection-unlocks.tsx.
import { useMemo, useState, type CSSProperties } from "react";
import { useCareerSummary } from "../career/career-ui";
import { rewardLabel } from "../career/career-labels";
import { careerStore, economy } from "../career/career";
import { useCareer } from "../career/use-career";
import { navigate, replaceRoute } from "../shell/routing";
import { collectedSeries, collectionSeriesName, RecentCards, useCollectionFaces } from "./collection-shelf";
import { CollectionRecord, LevelTrack } from "./collection-record";
import { CollectionUnlocks, useUnlocks } from "./collection-unlocks";
import { PackCounter } from "./pack-counter";
import { SeriesBinder } from "./series-binder";
import { SupplyCabinet } from "../story/supply-cabinet";
import { ReprintedCardsLink } from "../cards/reprinted-cards";
import "./collection-page.css";
import { DiplomaWall, Wardrobe } from "./wardrobe";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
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

export default function CollectionPage({ routeTab }: { routeTab?: string }) {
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

  if (!summary || !state) {
    return <main className="page-shell shell collection-page" aria-labelledby="collection-title">
      <header className="collection-heading"><h1 id="collection-title">Collection</h1></header>
      <section className="collection-note" aria-label="Dojo record"><p>{economy.unlockEverything ? "Everything is unlocked in this build. Play any card, fighter or Boss." : "Turn on site storage to save your Dojo Record, Merit and Booster Tickets."}</p><button type="button" className="button ghost" onClick={() => navigate({ page: "cards" })}>Browse all cards <span aria-hidden="true">→</span></button></section>
    </main>;
  }

  const nextUnlock = unlocks.find((entry) => !entry.owned);
  const shownSeries = collectedSeries(series);
  const binderSeries = shownSeries.find((entry) => entry.id === binderId) ?? shownSeries.find((entry) => entry.unlocked && !entry.complete) ?? shownSeries[0];
  const filed = shownSeries.reduce((total, entry) => total + entry.owned, 0);
  const inSeries = shownSeries.reduce((total, entry) => total + entry.total, 0);
  const hints: Record<CollectionTab, string> = {
    packs: summary.tickets ? `${summary.tickets} ${summary.tickets === 1 ? "ticket" : "tickets"}` : "No tickets",
    supply: summary.readOnly ? "Foil desk" : cashLabel(shop.balance(state).left),
    record: `Level ${summary.level}`,
    unlocks: nextUnlock ? `Next at Level ${nextUnlock.level}` : "All cleared",
    cards: `${filed} of ${inSeries} filed`,
    wardrobe: summary.diploma,
  };
  const tabs: PageTab<CollectionTab>[] = BLANK_TABS.map((entry) => ({ ...entry, hint: hints[entry.id] }));

  return <main className="page-shell shell collection-page" aria-labelledby="collection-title">
    <header className="collection-heading">
      <h1 id="collection-title">Collection</h1>
      <span><Term id="clearance-level">Clearance Level</Term> {summary.level} · <b className="collection-score" title="Your collection score: every card, foil, finished series and fighter adds to it">Collection {score.toLocaleString()}</b></span>
      <div className="collection-head-links">
        <button type="button" className="text-link collection-earn-link" onClick={showEarning}>How Merit is earned <span aria-hidden="true">›</span></button>
        <ReprintedCardsLink className="collection-earn-link" />
      </div>
    </header>
    <PageTabs id="collection" label="Collection" tabs={tabs} value={tab} onChange={setTab} route={tabRoute} sticky className="collection-folder">
      {tab === "packs" && <>
        {state.openDojo && <aside className="collection-note" role="note"><p><b>Open Dojo is on.</b> The full catalog is on loan and matches pay nothing. Your record is safe.</p><button type="button" className="button ghost" onClick={() => careerStore.setOpenDojo(false)}>Back to My Collection</button></aside>}
        <PackCounter series={shownSeries} state={state} readOnly={summary.readOnly} />
        {phone
          ? <details className="collection-more"><summary>More <small>Recently filed</small></summary><RecentCards opened={state.opened} faces={faces} /></details>
          : <RecentCards opened={state.opened} faces={faces} />}
        <button type="button" className="button ghost collection-browse" onClick={() => navigate({ page: "cards" })}>Browse all cards <span aria-hidden="true">→</span></button>
      </>}
      {tab === "supply" && <>
        {!summary.readOnly && <SupplyCabinet state={state} />}
        <FoilDrawDesk />
      </>}
      {tab === "record" && <>
        <CollectionRecord summary={summary} state={state} earnOpen={earnOpen} onEarnToggle={setEarnOpen} onPackCounter={() => chooseTab("packs")} />
        <LevelTrack summary={summary} showAllLevels={showAllLevels} onShowAll={setShowAllLevels} />
      </>}
      {tab === "unlocks" && <>
        <CollectionUnlocks unlocks={unlocks} showAllUnlocks={showAllUnlocks} onShowAll={setShowAllUnlocks} />
      </>}
      {tab === "cards" && <>
        <section className="collection-block" aria-labelledby="series-title">
          <header><span className="eyebrow">{filed} of {inSeries} series cards filed</span><h2 id="series-title">Card series</h2><p>Booster packs hold up to five cards you have not filed yet. Finishing a series pays every time: its rewards, and confetti. Choose a series to open its binder page.</p></header>
          <div className="series-grid" data-pager-ignore="">
            {shownSeries.map((entry) => <button type="button" key={entry.id} aria-pressed={entry.id === binderSeries?.id} onClick={() => setBinderId(entry.id)} className={`series-card${entry.unlocked ? "" : " is-locked"}${entry.complete ? " is-complete" : ""}${entry.look ? " has-look" : ""}`} style={entry.look ? ({ "--series-tape": entry.look.tape } as CSSProperties) : undefined}>
              <h3>{collectionSeriesName(entry.name)}</h3>
              <div className="series-bar" role="img" aria-label={`${entry.owned} of ${entry.total} cards`}><i style={{ width: `${entry.total ? Math.round((entry.owned / entry.total) * 100) : 0}%` }} /></div>
              <p><b>{entry.owned}/{entry.total}</b> {entry.complete ? "· complete" : entry.unlocked ? "· open" : `· opens at Clearance Level ${entry.unlockLevel}`}</p>
              {entry.completionReward && <small>Complete: {rewardLabel(entry.completionReward)}</small>}
            </button>)}
          </div>
        </section>
        {binderSeries && <SeriesBinder key={binderSeries.id} series={binderSeries} state={state} preview />}
      </>}
      {tab === "wardrobe" && <>
        <Wardrobe level={summary.position} />
        <DiplomaWall level={summary.level} inSheet />
      </>}
    </PageTabs>
  </main>;
}
