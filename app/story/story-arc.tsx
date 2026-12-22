// The Saga spine and the arc screen (framework S1, S2; SM2-096, SM2-152, SM2-154): every arc of the package as a cover
// in the Saga's order (the chosen one lit, a locked one a silhouette with its tease), then the chosen arc's lead on stage
// with the Story loan badge, the Keepsake and kept card the next chapter starts with, and its chapters: won, now, open,
// locked (the chapter before is not won yet) or planned, each with its boss and the Gold Stars a first clear pays.
// What is open is the engine's (engine/story/saga.mjs sagaSpine); won and current come from the save.
import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { useFirstVisit } from "../ui/first-visit";
import { sagaChapterArt, sagaNames, sagaPortrait, sagaSprite } from "./story-assets";
import { arcChapters, arcStars, deckRows, starterDeckOf, type RunEnv } from "./story-view.ts";
import { chapterLabel, arcProgressWords } from "./story-chapter-label";
import { LeadFile } from "./story-lead-file";
import { WorldSoFar, type Bulletin } from "./story-world";
import "./story-arcs-phone.css";
import { useStoryScrollMemory } from "./story-scroll-memory";

// The first-visit card's copy stays out of the picker's chunk until a new player needs it.
const StoryHeroCard = lazyWithRetry(() => import("./story-hero-card"));

type SagaProgress = { won: string[]; current: string | null };
/** An arc as the spine shows it (engine sagaSpine). */
export type SpineArc = { id: string; open: boolean; comingSoon?: boolean; complete: boolean; won: number; chapters: { id: string; won: boolean; playable: boolean; open: boolean }[] };
/** What the arc screen reads from the Saga: the spine, each arc's Keepsake and kept card, and hand-off stamps by chapter. */
export type SagaShelf = { spine: SpineArc[]; keepsake: (arcId: string) => { deskItem: string | null; card: string | null }; stamp: (chapterId: string) => string | null; world?: Bulletin[]; replay?: (chapterId: string) => string | null };

type PickArc = (arcId: string) => void;

/**
 * The arc strip (UX-13, W1-14): the covers of the chosen arc's act only, so a phone's first screen is one row of covers
 * and the act select above it is the one way to another act (40 covers are never all in the Tab order). Each cover's
 * spoken name is unique (act and arc number). A locked cover still opens its arc's own "Opens when ..." note.
 */
function ArcStrip({ env, spine, arcId, onPick }: { env: RunEnv; spine: SpineArc[]; arcId: string; onPick: PickArc }) {
  const act = env.pkg.arcs.get(arcId)?.act ?? "";
  const inAct = spine.filter((entry) => (env.pkg.arcs.get(entry.id)?.act ?? "") === act);
  return <div className="saga-covers" role="group" aria-label={act ? `Act ${act} arcs` : "Arcs"}>
    {inAct.map((entry, index) => {
      const cover = env.pkg.arcs.get(entry.id);
      const portrait = entry.open ? sagaPortrait(cover?.protagonistId) : undefined;
      const shut = entry.comingSoon ? "Coming soon" : "Locked";
      const name = entry.open ? sagaNames.fighter(cover?.protagonistId) : shut, count = arcProgressWords(entry);
      return <button key={entry.id} type="button" aria-pressed={entry.id === arcId} className={`saga-cover${entry.open ? "" : " is-locked"}${entry.complete ? " is-complete" : ""}`} onClick={() => onPick(entry.id)}
        aria-label={`${act ? `Act ${act}, arc` : "Arc"} ${index + 1}: ${entry.open ? `${name}, ${count}` : `${shut.toLowerCase()}, ${cover?.title ?? "arc"}`}${entry.complete ? ", complete" : ""}`}>
        {portrait ? <img src={portrait} alt="" decoding="async" /> : <span className="saga-silhouette" aria-hidden="true" />}
        <b>{entry.open ? name : cover?.title ?? name}</b>{" "}<small>{entry.open ? count : shut}</small>
      </button>;
    })}
  </div>;
}

/**
 * "Main case 2 of 4" or "Side case 1 of 1": where the chosen arc sits among its act's main line (`path: "key"`) or its
 * side stories (new-player pass: nothing marked which was which). An arc with no path counts on the main line.
 */
function caseKind(env: RunEnv, arcId: string, actArcs: SpineArc[]) {
  const side = (id: string) => env.pkg.arcs.get(id)?.path === "side";
  const same = actArcs.filter((entry) => side(entry.id) === side(arcId));
  return `${side(arcId) ? "Side case" : "Main case"} ${same.findIndex((entry) => entry.id === arcId) + 1} of ${same.length}`;
}

type ChapterState = "won" | "now" | "open" | "locked" | "planned";
const PLAYABLE: readonly ChapterState[] = ["won", "now", "open"];
const STATE_WORDS: Record<ChapterState, string> = { won: "Won", now: "Now", open: "Open", locked: "Locked", planned: "Planned" };

export function SagaArcPicker({ env, progress, shelf, onPlay, initialArc, fresh = false, notice = null }: { env: RunEnv; progress: SagaProgress; shelf: SagaShelf; onPlay: (arcId: string, chapterId: string) => void; initialArc?: string; fresh?: boolean; notice?: ReactNode }) {
  const spine = shelf.spine;
  const lit = spine.find((entry) => entry.open && !entry.complete)?.id ?? spine.find((entry) => entry.open)?.id;
  const [arcId, setArcId] = useState(initialArc ?? lit ?? spine[0]?.id);
  const arc = env.pkg.arcs.get(arcId) ?? env.pkg.arcs.get(spine[0]?.id);
  const spineArc = spine.find((entry) => entry.id === arc?.id);
  const opens = new Map((spineArc?.chapters ?? []).map((chapter) => [chapter.id, chapter.open]));
  const chapters = arc ? arcChapters(env, arc.id, progress) : [];
  const stateOf = (chapter: (typeof chapters)[number]): ChapterState => (chapter.current ? "now" : chapter.won ? "won" : !chapter.playable ? "planned" : opens.get(chapter.id) ? "open" : "locked");
  const playable = (chapter: (typeof chapters)[number]) => PLAYABLE.includes(stateOf(chapter));
  const next = chapters.find((chapter) => stateOf(chapter) === "now") ?? chapters.find((chapter) => stateOf(chapter) === "open") ?? chapters.find(playable);
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = chapters.find((chapter) => chapter.id === picked && playable(chapter)) ?? next;
  const lead = arc ? sagaSprite(arc.protagonistId, "ready-stance") : null;
  const stars = arc ? arcStars(arc) : 0;
  const unwritten = chapters.filter((chapter) => !chapter.playable).length;
  const kept = arc ? shelf.keepsake(arc.id) : { deskItem: null, card: null };
  const listId = useId();
  const [firstVisit, dismissIntro] = useFirstVisit("story-hero");
  const pickerRef = useRef<HTMLElement>(null);
  useStoryScrollMemory(pickerRef, pageScroller, "entry:sagaArcsScroll");
  if (!arc) return <section className="saga-arcs"><p>No story package is installed.</p></section>;
  const locked = !spineArc?.open;
  // Coming soon (engine availability.mjs): a calm card, title and tease, with no chapters to tap into.
  const comingSoon = Boolean(spineArc?.comingSoon);
  const savedArc = progress.current && !chosen?.current ? spine.find((entry) => entry.chapters.some((chapter) => chapter.id === progress.current)) : null;
  const savedChapter = savedArc ? env.pkg.chapters.get(progress.current) : null;
  // A new player's first screen: the introduction carries the one Play button, so the dock waits until it is read.
  const intro = fresh && firstVisit && !locked && chosen ? chosen : null;
  const actArcs = spine.filter((entry) => env.pkg.arcs.get(entry.id)?.act === arc.act);
  const acts = [...new Set(spine.map((entry) => env.pkg.arcs.get(entry.id)?.act).filter(Boolean))];
  const pickArc = (id: string) => { setArcId(id); setPicked(null); };
  return <section ref={pickerRef} className="saga-arcs" aria-labelledby={`${listId}-title`}>
    <header className="saga-arcs-head">
      <div className="saga-act-nav">
        <span className="saga-eyebrow">{arc.act ? `Act ${arc.act} · ` : ""}{caseKind(env, arc.id, actArcs)}</span>
        {acts.length > 1 && <select aria-label="Jump to act" value={arc.act ?? ""} onChange={(event) => {
          const act = event.currentTarget.value;
          const first = spine.find((entry) => env.pkg.arcs.get(entry.id)?.act === act);
          if (first) pickArc(first.id);
        }}>{acts.map((act) => <option key={act} value={act}>Act {act}</option>)}</select>}
      </div>
      <ArcStrip env={env} spine={spine} arcId={arc.id} onPick={pickArc} />
    </header>
    {notice}
    <ArcBanner env={env} spine={spine} arc={arc} locked={locked} comingSoon={comingSoon} kept={kept} titleId={`${listId}-title`} focus={comingSoon && arc.id === initialArc} />
    {!comingSoon && <ChapterList env={env} chapters={chapters} stateOf={stateOf} chosenId={chosen?.id} arcLocked={locked} shelf={shelf} onPick={setPicked} />}
    {intro && <Suspense fallback={null}><StoryHeroCard onPlay={() => { dismissIntro(); onPlay(arc.id, intro.id); }} onDismiss={dismissIntro} /></Suspense>}
    <WorldSoFar bulletins={shelf.world ?? []} />
    {!locked && <LeadFile leadId={arc.protagonistId} starterDeck={starterDeckOf(env)} rows={(deck) => deckRows(deck)} stamps={["Story loan"]} />}
    {stars > 0 && !comingSoon && <p className="saga-note saga-arc-pays">{spineArc?.complete ? `Arc complete: ${stars} Gold Stars paid to ${lead?.name}.`
      : `${unwritten ? `${unwritten} of these chapters ${unwritten === 1 ? "is" : "are"} still being written. ` : ""}Finishing the arc pays ${stars} Gold Stars for ${lead?.name}, once.`}</p>}
    {!intro && <div className="saga-sheet-actions is-docked">
      {savedArc && savedChapter && <button type="button" className={locked ? "saga-primary" : "saga-ghost saga-return"} onClick={() => onPlay(savedArc.id, savedChapter.id)}>Resume {savedChapter.title} · {env.pkg.arcs.get(savedArc.id)?.title}</button>}
      {comingSoon ? <button type="button" className="saga-ghost saga-chapter-go is-soon" disabled>Coming soon</button>
        : (!locked || !savedChapter) && <button type="button" className="saga-primary saga-chapter-go" disabled={!chosen || locked} onClick={() => chosen && onPlay(arc.id, chosen.id)}>{locked ? "Locked" : chosen ? `${chosen.current ? "Continue" : chosen.won ? "Replay" : "Play"} ${chapterLabel(arc.chapters, chosen.id, chosen.title)}` : "No chapter is playable yet"}</button>}
      {chosen && !locked && progress.current && !chosen.current && <p className="saga-note is-on-ink">This starts a new run and closes the one in progress.</p>}
    </div>}
  </section>;
}

/** The picker's scroller on a phone held upright: the page holding it (story-arcs-phone.css). */
const pageScroller = (picker: HTMLElement) => picker.closest<HTMLElement>(".saga-page");

/** The chosen arc's banner: its art or lead, title and tease, the Story loan line or what opens it, and what it carries in. */
function ArcBanner({ env, spine, arc, locked, comingSoon, kept, titleId, focus }: { env: RunEnv; spine: SpineArc[]; arc: any; locked: boolean; comingSoon: boolean; kept: { deskItem: string | null; card: string | null }; titleId: string; focus: boolean }) {
  // A link into a coming-soon case lands here: focus its card, so the player hears what it is and that it waits.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focus) headingRef.current?.focus(); }, [focus]);
  const lead = sagaSprite(arc.protagonistId, "ready-stance");
  const arcArt = sagaChapterArt(arc.cover);
  // What opens a locked arc: one arc (the hand-off before it), or every key arc of the act before (an act's gate).
  const gate: string[] = locked ? [arc.opensAfter?.arcComplete, ...(arc.opensAfter?.allOf ?? []).map((entry: { arcComplete?: string }) => entry.arcComplete)].filter(Boolean) : [];
  const opener = gate.length === 1 ? env.pkg.arcs.get(gate[0]) : null;
  const gateAct = gate.length > 1 ? env.pkg.arcs.get(gate[0])?.act : null;
  const gateDone = gate.filter((arcId) => spine.find((entry) => entry.id === arcId)?.complete).length;
  return <div className={`saga-lead${locked ? " is-locked" : ""}${comingSoon ? " is-coming-soon" : ""}`}>
    {arcArt ? <img className="saga-arc-art" src={arcArt} alt="" decoding="async" />
        : !locked && lead?.url ? <img src={lead.url} alt="" decoding="async" /> : <span className="saga-silhouette" aria-hidden="true" />}
      <div>
        <h1 id={titleId} ref={headingRef} tabIndex={-1}>{arc.title}</h1>
        {arc.tease && <p>{arc.tease}</p>}
        {comingSoon ? <p className="saga-note saga-coming-soon"><b>Coming soon</b> This case is still being written.</p>
          : locked ? <p className="saga-note">{gateAct ? `Opens when Act ${gateAct}'s key arcs are complete: ${gateDone} of ${gate.length} done.` : `Opens when ${opener ? `${sagaNames.fighter(opener.protagonistId)}'s arc` : "an earlier arc"} is complete.`}</p>
          : <p className="saga-note"><span className="saga-loan">Story loan</span> {arc.path === "finale" ? `You present the evidence. ${lead?.name} fights for your case.` : `Follow ${lead?.name}’s testimony and play their bouts.`}</p>}
        {!locked && (kept.deskItem || kept.card) && <p className="saga-note saga-kept">Carried in: {[kept.deskItem ? `Keepsake ${env.pkg.deskItems.get(kept.deskItem)?.name ?? kept.deskItem}` : "", kept.card ? `card ${sagaNames.card(kept.card)}` : ""].filter(Boolean).join(" · ")}</p>}
      </div>
    </div>;
}

type ArcChapter = ReturnType<typeof arcChapters>[number];

/** The arc's chapters as buttons: art, number and hand-off stamp, boss and Gold Stars, and its state word. */
function ChapterList({ env, chapters, stateOf, chosenId, arcLocked, shelf, onPick }: { env: RunEnv; chapters: ArcChapter[]; stateOf: (chapter: ArcChapter) => ChapterState; chosenId?: string; arcLocked: boolean; shelf: SagaShelf; onPick: (chapterId: string) => void }) {
  return <ol className="saga-chapters" aria-label="Chapters">
    {chapters.map((chapter, index) => {
      const art = sagaChapterArt(env.pkg.chapters.get(chapter.id)?.titleCard);
      const state = stateOf(chapter);
      const stamp = shelf.stamp(chapter.id);
      return <li key={chapter.id}>
        <button type="button" className={`saga-chapter is-${state}${chosenId === chapter.id ? " is-picked" : ""}`} disabled={!PLAYABLE.includes(state)} aria-pressed={chosenId === chapter.id} onClick={() => onPick(chapter.id)}>
          {art ? <img src={art} alt="" decoding="async" loading="lazy" /> : <span className="saga-chapter-art" aria-hidden="true">{chapter.number}</span>}
          <span className="saga-chapter-text">
            <small>Chapter {chapter.number}{stamp ? <> · <em className="saga-stamp-word">{stamp}</em></> : null}</small>
            <b>{chapter.title}</b>
            <span>{chapter.bossId ? `Boss: ${sagaNames.fighter(chapter.bossId)}` : "Boss to come"}{chapter.goldStars ? ` · ${chapter.goldStars} Gold Star${chapter.goldStars === 1 ? "" : "s"}` : ""}{chapter.won && shelf.replay?.(chapter.id) ? ` · ${shelf.replay(chapter.id)}` : ""}</span>
            {state === "locked" && <span>{arcLocked ? "Finish the arc’s unlock requirement first." : `Finish ${chapters[index - 1]?.title ?? "the previous chapter"} to open this chapter.`}</span>}
          </span>
          <em className={`saga-chapter-state is-${state}`}>{STATE_WORDS[state]}</em>
        </button>
      </li>;
    })}
  </ol>;
}
