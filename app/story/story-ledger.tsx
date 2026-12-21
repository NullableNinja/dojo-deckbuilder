// The Arc Ledger (#campaigns/story/ledger; framework §6.2, SM2-158): every act of the Saga in order, each arc's chapters
// with the Gold Stars they have paid and the best run that won them, the v1 Archive shelf for acts still being written,
// and the finale. Loaded on demand (the act titles come from the v1 story data). The figures are the engine's
// (engine/story/ledger.mjs arcLedger); this screen only prints them.
import { arcLedger } from "../../engine/story/ledger.mjs";
import { sagaSpine } from "../../engine/story/saga.mjs";
import classicActs from "virtual:classic-act-headings";
import { sagaNames, sagaPortrait } from "./story-assets";
import type { RunEnv } from "./story-view.ts";
import { Suspense, useEffect, useRef, useState } from "react";
import { createChapterRun } from "../../engine/story/chapter-run.mjs";
import { loadSagaChapters } from "./story-package";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { sceneCount, sceneShelf, type SceneChapter, type SceneEntry } from "./story-scenes.ts";
import { runState, type Saga } from "./story-store.ts";
import { cardMotionDisabled } from "../cards/card-motion";
import { useArchivedMatches } from "../replay/replay-archive.ts";
import { BINDER_LIMIT, keepBlocker, keepHighlight, readBinder, removeHighlight, storyBouts, type Highlight } from "./story-binder.ts";
import { serializeRoute } from "../shell/routing";
import { RetiredMatchNotice } from "../play/retired-match-notice";
import { useRetiredCodes } from "../collection/use-retired-codes.ts";
import { softFailure } from "../platform/soft-failure.ts";
import "./story-ledger-index.css";

const SagaStage = lazyWithRetry(() => import("./story-stage"));

type Stars = { paid: number; possible: number };
type LedgerChapter = { id: string; number: number; title: string; playable: boolean; won: boolean; fromV1: boolean; stars: Stars; shards: number; best: { caseNumber: string | null; rolls: number; laps: number; level: number; boutsWon: number; bouts: number; how: Record<string, number> } | null };
type LedgerArc = { id: string; title: string; protagonistId: string; open: boolean; comingSoon?: boolean; complete: boolean; stars: Stars & { arc: number }; chapters: LedgerChapter[] };
type LedgerAct = { id: string; title: string | null; written: boolean; arcs: LedgerArc[]; archive: { filed: boolean; chaptersWon: string[]; pagesFiled: string[] } | null };
type Ledger = { acts: LedgerAct[]; finale: { title: string | null } | null; totals: { starsPaid: number; starsPossible: number; chaptersWon: number; chaptersPlayable: number; arcsComplete: number; arcs: number } };

const HOW_WORDS: Record<string, string> = { hand: "by hand", watched: "watched", quick: "quick-filed", sim: "simulated" };
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function bestLine(best: NonNullable<LedgerChapter["best"]>) {
  const how = Object.entries(best.how).map(([key, count]) => `${count} ${HOW_WORDS[key] ?? key}`).join(", ");
  return `${plural(best.rolls, "roll")}, ${plural(best.laps, "lap")}, level ${best.level}, ${best.boutsWon} of ${plural(best.bouts, "bout")} won${how ? ` (${how})` : ""}`;
}

const STATE_WORDS = { won: "Won", open: "Open", locked: "Locked", planned: "Planned" } as const;
const chapterAnchor = (id: string) => `saga-ledger-chapter-${id}`;
const arcAnchor = (id: string) => `saga-ledger-arc-${id}`;

function jumpToLedgerEntry(id: string, fallback?: string) {
  const target = document.getElementById(id) ?? (fallback ? document.getElementById(fallback) : null);
  if (!target) return;
  const act = target.closest("details");
  if (act) act.open = true;
  target.scrollIntoView({ block: "start" });
  target.focus({ preventScroll: true });
}

/**
 * A chapter's stamp. Open means the same as on the chapter picker (the engine's sagaSpine: the chapter before is won), not
 * merely that its arc is open: the ledger said Open for chapters the picker showed Locked (mobile audit story-11).
 */
function ChapterRow({ chapter, open, current }: { chapter: LedgerChapter; open: boolean; current: boolean }) {
  const state = chapter.won ? "won" : !chapter.playable ? "planned" : open ? "open" : "locked";
  return <li className={`saga-ledger-chapter is-${state}`} id={chapterAnchor(chapter.id)} tabIndex={-1} aria-current={current ? "step" : undefined}>
    <span className="saga-ledger-number" aria-hidden="true">{chapter.number}</span>
    <span className="saga-ledger-text">
      <b>{chapter.title}{current && <small> · Saved chapter</small>}</b>
      <small>
        {chapter.won ? (chapter.fromV1 ? "Filed before the Saga" : "Won") : chapter.playable ? "Not won yet" : "Being written"}
        {chapter.stars.possible > 0 && ` · ${chapter.stars.paid ? `${chapter.stars.paid} Gold Star${chapter.stars.paid === 1 ? "" : "s"} paid` : `${chapter.stars.possible} Gold Star${chapter.stars.possible === 1 ? "" : "s"} on a first clear`}`}
        {!chapter.won && chapter.shards > 0 && ` · ${plural(chapter.shards, "shard")} toward a star`}
      </small>
      {chapter.best && <small className="saga-ledger-best">Best run: {bestLine(chapter.best)}{chapter.best.caseNumber && <> · <span className="saga-ledger-case">Case {chapter.best.caseNumber.split("/").at(-1)}</span></>}</small>}
    </span>
    <em className={`saga-chapter-state is-${state}`}>{STATE_WORDS[state]}</em>
  </li>;
}

function ArcCard({ arc, opens, current }: { arc: LedgerArc; opens: ReadonlyMap<string, boolean>; current?: string }) {
  const portrait = arc.open ? sagaPortrait(arc.protagonistId) : undefined;
  const won = arc.chapters.filter((chapter) => chapter.won).length;
  return <article id={arcAnchor(arc.id)} tabIndex={-1} className={`saga-ledger-arc${arc.complete ? " is-complete" : ""}${arc.open ? "" : " is-locked"}`} aria-label={`${arc.title}, ${sagaNames.fighter(arc.protagonistId)}'s arc${arc.comingSoon ? ", coming soon" : ""}`}>
    <header>
      {portrait ? <img src={portrait} alt="" decoding="async" loading="lazy" /> : <span className="saga-silhouette" aria-hidden="true" />}
      <span>
        <b>{arc.title}</b>
        <small>{arc.open ? sagaNames.fighter(arc.protagonistId) : arc.comingSoon ? "Coming soon" : "Locked"} · {won} of {plural(arc.chapters.length, "chapter")} won{arc.complete ? " · complete" : ""}</small>
      </span>
      <span className="saga-ledger-stars" role="img" aria-label={`${arc.stars.paid} of ${arc.stars.possible} Gold Stars earned`}><b>{arc.stars.paid}</b>/{arc.stars.possible} ★<small>Stars earned</small></span>
    </header>
    {/* A locked arc is its header alone: its chapters are listed once it opens. */}
    {arc.open && <ol className="saga-ledger-chapters">{arc.chapters.map((chapter) => <ChapterRow key={chapter.id} chapter={chapter} open={arc.open && (opens.get(chapter.id) ?? false)} current={chapter.id === current} />)}</ol>}
    {arc.open && arc.stars.arc > 0 && <p className="saga-note">{arc.complete ? `Arc complete: ${arc.stars.arc} Gold Stars paid.` : `Finishing the arc pays ${arc.stars.arc} Gold Stars, once.`}</p>}
  </article>;
}

/** One bout's line: who fought whom, how it ended and when. */
const boutLine = (entry: { fighters: string[]; human: number; winner: number | null; rounds: number; at: string }) => {
  const you = entry.fighters[entry.human] ?? entry.fighters[0];
  const them = entry.fighters.find((_, seat) => seat !== entry.human) ?? "";
  const result = entry.winner === null ? "unfinished" : entry.winner === entry.human ? "won" : "lost";
  return `${sagaNames.fighter(you)} vs ${sagaNames.fighter(them)} · ${result} in ${entry.rounds} round${entry.rounds === 1 ? "" : "s"} · ${entry.at.slice(0, 10)}`;
};

/**
 * The Highlight Binder (SM2-159): up to ten Story bouts kept as replay codes, each one tap from Instant Replay; recent
 * Story bouts from this device's archive can be kept, a kept one taken out.
 */
function HighlightBinder({ binder, setBinder }: { binder: Highlight[]; setBinder: (entries: Highlight[]) => void }) {
  const archive = useArchivedMatches();
  // A retired First Printing bout (app/play/retired-match.ts) no longer replays: its entry says so and can be taken out,
  // and one still in the archive is not offered for keeping.
  const retired = useRetiredCodes([...binder.map((entry) => entry.code), ...storyBouts(archive).map((match) => match.code)]);
  const recent = storyBouts(archive).filter((match) => !binder.some((entry) => entry.id === match.id) && !retired.has(match.code)).slice(0, 5);
  return <section className="saga-ledger-act saga-binder" aria-labelledby="saga-binder-title">
    <h2 id="saga-binder-title" tabIndex={-1}><span>Highlight Binder</span> <span aria-live="polite">{binder.length} of {BINDER_LIMIT} saved for replay</span></h2>
    {binder.length ? <ul className="saga-binder-list">{binder.map((entry) => retired.has(entry.code) ? <li key={entry.id} className="is-retired">
      <span><b>{entry.label || boutLine(entry)}</b>{entry.label && <small>{boutLine(entry)}</small>}</span>
      <RetiredMatchNotice action={{ label: "Remove highlight", onClick: () => setBinder(removeHighlight(entry.id)), ariaLabel: `Remove highlight: ${boutLine(entry)}` }} />
    </li> : <li key={entry.id}>
      <span><b>{entry.label || boutLine(entry)}</b>{entry.label && <small>{boutLine(entry)}</small>}</span>
      <a className="saga-ghost" href={serializeRoute({ page: "replay", code: entry.code })}>Replay</a>
      <button type="button" className="saga-ghost" onClick={() => setBinder(removeHighlight(entry.id))} aria-label={`Remove highlight: ${boutLine(entry)}`}>Remove highlight</button>
    </li>)}</ul> : <p className="saga-note">Keep your best Story bouts here to watch again in Instant Replay.</p>}
    {recent.length > 0 && <>
      <h3 className="saga-binder-sub">Recent Story bouts</h3>
      <ul className="saga-binder-list">{recent.map((match) => {
        const blocked = keepBlocker(binder, match);
        return <li key={match.id}>
          <span><b>{boutLine(match)}</b>{blocked && <small>{blocked}</small>}</span>
          <button type="button" className="saga-ghost" disabled={Boolean(blocked)} onClick={() => setBinder(keepHighlight(match, ""))}>Save highlight</button>
        </li>;
      })}</ul>
    </>}
  </section>;
}

type Reading = { env: RunEnv; state: unknown; chapter: SceneChapter; entry: SceneEntry };

/**
 * Scenes (the Night Book's replays): every story scene you have seen, by arc and chapter, to read again. The chapter
 * loads when you open one of its scenes; reading changes nothing (a choice is shown, never filed).
 */
function SceneShelf({ shelf }: { shelf: ReturnType<typeof sceneShelf> }) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const read = async (chapter: SceneChapter, entry: SceneEntry, button: HTMLButtonElement) => {
    opener.current = button;
    setFailed(false);
    setLoading(true);
    try {
      const loaded = await loadSagaChapters([chapter.chapterId]);
      setReading({ env: loaded, state: createChapterRun(loaded, { arcId: chapter.arcId, chapterId: chapter.chapterId, seed: 1, replay: true }), chapter, entry });
    } catch (failure) { setFailed(true); softFailure("saga-scene-replay", failure); }
    finally { setLoading(false); }
  };
  const close = () => { setReading(null); window.requestAnimationFrame(() => opener.current?.focus({ preventScroll: true })); };
  return <section className="saga-ledger-act saga-scenes" aria-labelledby="saga-scenes-title">
    <h2 id="saga-scenes-title" tabIndex={-1}><span>Scenes</span> {plural(sceneCount(shelf), "scene")} to read again</h2>
    {loading && <p className="saga-note" role="status">Opening scene…</p>}
    {failed && <p className="saga-note" role="alert">The scene could not open. Try it again here.</p>}
    {shelf.length ? shelf.map((arc) => <details key={arc.arcId} className="saga-scenes-arc">
      <summary><b>{sagaNames.fighter(arc.protagonistId)}</b> {arc.title}</summary>
      {arc.chapters.map((chapter) => <div key={chapter.chapterId} className="saga-scenes-chapter">
        <h3>Ch {chapter.number} · {chapter.title}</h3>
        <div className="saga-scenes-row">{chapter.scenes.map((entry) => <button key={entry.sceneId} type="button" className="saga-ghost" disabled={loading}
          onClick={(event) => void read(chapter, entry, event.currentTarget)} aria-label={`Read again: ${chapter.title}, ${entry.label}`}>{entry.label}</button>)}</div>
      </div>)}
    </details>) : <p className="saga-note">The scenes you see in Story Mode are kept here to read again.</p>}
    {reading && <Suspense fallback={<p className="saga-note" role="status">Opening scene…</p>}><SagaStage env={reading.env} state={reading.state as never} sceneId={reading.entry.sceneId} still={cardMotionDisabled()}
      title={`Ch ${reading.chapter.number} · ${reading.chapter.title}`} leaveLabel="Close" onLeave={close} onDone={close} /></Suspense>}
  </section>;
}

export default function SagaLedger({ env, saga, onBack, linkedChapter }: { env: RunEnv; saga: Saga; onBack: () => void; linkedChapter?: string }) {
  const [binder, setBinder] = useState<Highlight[]>(readBinder);
  const [openOnly, setOpenOnly] = useState(false);
  const savedRunScenes = [saga.run, saga.parkedRun].flatMap((run) => run ? runState(env, run)?.seenScenes ?? [] : []);
  const shelf = sceneShelf(env.pkg as never, saga as never, savedRunScenes);
  // The Renewal Hearing is the finale act's last arc, so it is listed with that act.
  const ledger: Ledger = arcLedger(env.pkg as never, saga, { acts: classicActs });
  const { totals } = ledger;
  // The act being played: the first with an open arc not yet complete (else the last act).
  const current = [saga.run, saga.parkedRun].find((run) => run && !run.night);
  const currentAct = ledger.acts.find((act) => act.arcs.some((arc) => arc.id === current?.arcId))?.id
    ?? ledger.acts.find((act) => act.arcs.some((arc) => arc.open && !arc.complete))?.id ?? ledger.acts.at(-1)?.id;
  const opens = new Map((sagaSpine(env.pkg as never, saga as never) as { chapters: { id: string; open: boolean }[] }[]).flatMap((arc) => arc.chapters.map((chapter) => [chapter.id, chapter.open] as const)));
  const linkedArcId = linkedChapter && ledger.acts.flatMap((act) => act.arcs).find((arc) => arc.chapters.some((chapter) => chapter.id === linkedChapter))?.id;
  useEffect(() => {
    if (linkedChapter && linkedArcId) jumpToLedgerEntry(chapterAnchor(linkedChapter), arcAnchor(linkedArcId));
  }, [linkedArcId, linkedChapter]);
  return <section className="saga-ledger" aria-labelledby="saga-ledger-title">
    <header className="saga-ledger-head">
      <span className="saga-eyebrow">The Saga · {env.pkg.title}</span>
      <h1 id="saga-ledger-title">Arc Ledger</h1>
      <p className="saga-ledger-totals">
        <span><b>{totals.starsPaid}</b> of {totals.starsPossible} Gold Stars paid</span>
        <span><b>{totals.chaptersWon}</b> of {plural(totals.chaptersPlayable, "chapter")} won</span>
        <span><b>{totals.arcsComplete}</b> of {plural(totals.arcs, "arc")} complete</span>
      </p>
    </header>
    <nav className="saga-ledger-index" aria-label="Arc Ledger sections">
      <button type="button" className="saga-ghost" onClick={() => jumpToLedgerEntry(current ? chapterAnchor(current.chapterId) : `saga-ledger-act-${currentAct}`, `saga-ledger-act-${currentAct}`)}>Progress <small>{totals.chaptersWon} won</small></button>
      <button type="button" className="saga-ghost" onClick={() => jumpToLedgerEntry("saga-binder-title")}>Highlights <small>{binder.length} kept</small></button>
      <button type="button" className="saga-ghost" onClick={() => jumpToLedgerEntry("saga-scenes-title")}>Scenes <small>{sceneCount(shelf)} seen</small></button>
    </nav>
    <label className="saga-ledger-filter"><input type="checkbox" checked={openOnly} onChange={(event) => setOpenOnly(event.target.checked)} /> Show unlocked arcs only</label>
    {/* Each act folds (42 arcs are a long read on a phone): the act being played is open, the others one line each. */}
    {ledger.acts.filter((act) => !openOnly || act.arcs.some((arc) => arc.open)).map((act) => {
      const chapters = act.arcs.flatMap((arc) => arc.chapters);
      const wonHere = chapters.filter((chapter) => chapter.won).length;
      return <details key={act.id} className={`saga-ledger-act${act.written ? "" : " is-unwritten"}`} open={act.id === currentAct}>
        <summary><h2 id={`saga-ledger-act-${act.id}`} tabIndex={-1}><span>Act {act.id}</span>{act.title && <> {act.title}</>}</h2><small>{act.written ? `${wonHere} of ${plural(chapters.length, "chapter")} won` : "Being written"}</small></summary>
        {act.written ? act.arcs.filter((arc) => !openOnly || arc.open).map((arc) => <ArcCard key={arc.id} arc={arc} opens={opens} current={current?.chapterId} />)
          : <p className="saga-note">Being written for the Saga.{act.archive && ` From the Classic boards: ${[act.archive.filed ? "act filed" : "", act.archive.chaptersWon.length ? plural(act.archive.chaptersWon.length, "chapter") + " won" : "", act.archive.pagesFiled.length ? plural(act.archive.pagesFiled.length, "page") + " filed" : ""].filter(Boolean).join(", ") || "started"}.`}</p>}
      </details>;
    })}
    {ledger.finale && <section className="saga-ledger-act is-unwritten" aria-labelledby="saga-ledger-finale">
      <h2 id="saga-ledger-finale"><span>Finale</span> {ledger.finale.title}</h2>
      <p className="saga-note">Being written for the Saga. It opens when every act is filed.</p>
    </section>}
    <HighlightBinder binder={binder} setBinder={setBinder} />
    <SceneShelf shelf={shelf} />
    <div className="saga-sheet-actions is-docked">
      <button type="button" className="saga-primary" onClick={onBack}>Back to the chapters</button>
    </div>
  </section>;
}
