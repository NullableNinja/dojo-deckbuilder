// The Saga spine and the arc screen (framework S1, S2; SM2-096, SM2-152, SM2-154): every arc of the package as a cover
// in the Saga's order (the chosen one lit, a locked one a silhouette with its tease), then the chosen arc's lead on stage
// with the Story loan badge, the Keepsake and kept card the next chapter starts with, and its chapters: won, now, open,
// locked (the chapter before is not won yet) or planned, each with its boss and the Gold Stars a first clear pays.
// What is open is the engine's (engine/story/saga.mjs sagaSpine); won and current come from the save.
import { useId, useState } from "react";
import { sagaChapterArt, sagaNames, sagaPortrait, sagaSprite } from "./story-assets";
import { arcChapters, arcStars, deckRows, starterDeckOf, type RunEnv } from "./story-view.ts";
import { LeadFile } from "./story-lead-file";
import { WorldSoFar, type Bulletin } from "./story-world";

type SagaProgress = { won: string[]; current: string | null };
/** An arc as the spine shows it (engine sagaSpine). */
export type SpineArc = { id: string; open: boolean; complete: boolean; won: number; chapters: { id: string; won: boolean; playable: boolean; open: boolean }[] };
/** What the arc screen reads from the Saga: the spine, each arc's Keepsake and kept card, and hand-off stamps by chapter. */
export type SagaShelf = { spine: SpineArc[]; keepsake: (arcId: string) => { deskItem: string | null; card: string | null }; stamp: (chapterId: string) => string | null; world?: Bulletin[]; replay?: (chapterId: string) => string | null };

type Pick = (arcId: string) => void;

/**
 * The arc strip (UX-13): the open arcs and the next arc to open sit in the strip; every later arc is filed under its
 * act's disclosure, so a new player's Tab goes from the lit arc to its chapters, not through 40 covers. Each cover's
 * spoken name is unique (act and arc number). A locked cover still opens its arc's own "Opens when ..." note, and stays
 * where it was tapped (its act opens with it).
 */
function ArcStrip({ env, spine, arcId, lit, onPick }: { env: RunEnv; spine: SpineArc[]; arcId: string; lit?: string; onPick: Pick }) {
  const counts = new Map<string, number>();
  const lastOpen = spine.map((entry) => entry.open).lastIndexOf(true);
  const covers = spine.map((entry, index) => {
    const cover = env.pkg.arcs.get(entry.id), act: string = cover?.act ?? "";
    const number = (counts.get(act) ?? 0) + 1;
    counts.set(act, number);
    const portrait = entry.open ? sagaPortrait(cover?.protagonistId) : undefined;
    const name = entry.open ? sagaNames.fighter(cover?.protagonistId) : "Locked", stars = `${entry.won}/${entry.chapters.length} ★`;
    return { act, shown: entry.open || entry.id === lit || index === lastOpen + 1, id: entry.id, button: <button key={entry.id} type="button" aria-pressed={entry.id === arcId} className={`saga-cover${entry.open ? "" : " is-locked"}${entry.complete ? " is-complete" : ""}`} onClick={() => onPick(entry.id)}
      aria-label={`${act ? `Act ${act}, arc` : "Arc"} ${number}: ${entry.open ? name : `locked, ${cover?.title ?? "arc"}`}, ${stars}${entry.complete ? ", complete" : ""}`}>
      {portrait ? <img src={portrait} alt="" decoding="async" /> : <span className="saga-silhouette" aria-hidden="true" />}
      <b>{entry.open ? name : cover?.title ?? name}</b>{" "}<small>{entry.open ? stars : "Locked"}</small>
    </button> };
  });
  const shown = covers.filter((cover) => cover.shown), filed = covers.filter((cover) => !cover.shown);
  return <>
    <div className="saga-covers" role="group" aria-label="Arcs open now">
      {shown.map((cover) => cover.button)}
    </div>
    {filed.length > 0 && <div className="saga-acts">{[...new Set(filed.map((cover) => cover.act))].map((act) => {
      const inAct = filed.filter((cover) => cover.act === act);
      return <details key={act} id={`saga-picker-act-${act}`} className="saga-act-fold" open={inAct.some((cover) => cover.id === arcId)}><summary>Act {act} <small>{inAct.length} ahead</small></summary>
        <div className="saga-covers is-filed">{inAct.map((cover) => cover.button)}</div>
      </details>;
    })}</div>}
  </>;
}

type ChapterState = "won" | "now" | "open" | "locked" | "planned";
const STATE_WORDS: Record<ChapterState, string> = { won: "Won", now: "Now", open: "Open", locked: "Locked", planned: "Planned" };

export function SagaArcPicker({ env, progress, shelf, onPlay, initialArc }: { env: RunEnv; progress: SagaProgress; shelf: SagaShelf; onPlay: (arcId: string, chapterId: string) => void; initialArc?: string }) {
  const spine = shelf.spine;
  const lit = spine.find((entry) => entry.open && !entry.complete)?.id ?? spine.find((entry) => entry.open)?.id;
  const [arcId, setArcId] = useState(initialArc ?? lit ?? spine[0]?.id);
  const arc = env.pkg.arcs.get(arcId) ?? env.pkg.arcs.get(spine[0]?.id);
  const spineArc = spine.find((entry) => entry.id === arc?.id);
  const opens = new Map((spineArc?.chapters ?? []).map((chapter) => [chapter.id, chapter.open]));
  const chapters = arc ? arcChapters(env, arc.id, progress) : [];
  const stateOf = (chapter: (typeof chapters)[number]): ChapterState => (chapter.current ? "now" : chapter.won ? "won" : !chapter.playable ? "planned" : opens.get(chapter.id) ? "open" : "locked");
  const playable = (chapter: (typeof chapters)[number]) => ["won", "now", "open"].includes(stateOf(chapter));
  const next = chapters.find((chapter) => stateOf(chapter) === "now") ?? chapters.find((chapter) => stateOf(chapter) === "open") ?? chapters.find(playable);
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = chapters.find((chapter) => chapter.id === picked && playable(chapter)) ?? next;
  const lead = arc ? sagaSprite(arc.protagonistId, "ready-stance") : null;
  const stars = arc ? arcStars(arc) : 0;
  const unwritten = chapters.filter((chapter) => !chapter.playable).length;
  const kept = arc ? shelf.keepsake(arc.id) : { deskItem: null, card: null };
  const listId = useId();
  if (!arc) return <section className="saga-arcs"><p>No story package is installed.</p></section>;
  const locked = !spineArc?.open;
  const savedArc = progress.current && !chosen?.current ? spine.find((entry) => entry.chapters.some((chapter) => chapter.id === progress.current)) : null;
  const savedChapter = savedArc ? env.pkg.chapters.get(progress.current) : null;
  const arcArt = sagaChapterArt(arc.cover);
  // What opens a locked arc: one arc (the hand-off before it), or every key arc of the act before (an act's gate).
  const gate: string[] = locked ? [arc.opensAfter?.arcComplete, ...(arc.opensAfter?.allOf ?? []).map((entry: { arcComplete?: string }) => entry.arcComplete)].filter(Boolean) : [];
  const opener = gate.length === 1 ? env.pkg.arcs.get(gate[0]) : null;
  const gateAct = gate.length > 1 ? env.pkg.arcs.get(gate[0])?.act : null;
  const gateDone = gate.filter((arcId) => spine.find((entry) => entry.id === arcId)?.complete).length;
  const actArcs = spine.filter((entry) => env.pkg.arcs.get(entry.id)?.act === arc.act);
  const acts = [...new Set(spine.map((entry) => env.pkg.arcs.get(entry.id)?.act).filter(Boolean))];
  const pickArc = (id: string) => { setArcId(id); setPicked(null); };
  return <section className="saga-arcs" aria-labelledby={`${listId}-title`}>
    <header className="saga-arcs-head">
      <div className="saga-act-nav">
        <span className="saga-eyebrow">{arc.act ? `Act ${arc.act} · ` : ""}Arc {actArcs.findIndex((entry) => entry.id === arc.id) + 1} of {actArcs.length}</span>
        {acts.length > 1 && <select aria-label="Jump to act" value={arc.act ?? ""} onChange={(event) => {
          const act = event.currentTarget.value;
          const first = spine.find((entry) => env.pkg.arcs.get(entry.id)?.act === act);
          if (first) pickArc(first.id);
          window.requestAnimationFrame(() => document.getElementById(`saga-picker-act-${act}`)?.scrollIntoView({ block: "nearest" }));
        }}>{acts.map((act) => <option key={act} value={act}>Act {act}</option>)}</select>}
      </div>
      <ArcStrip env={env} spine={spine} arcId={arc.id} lit={lit} onPick={pickArc} />
    </header>
    <div className={`saga-lead${locked ? " is-locked" : ""}`}>
      {arcArt ? <img className="saga-arc-art" src={arcArt} alt="" decoding="async" />
        : !locked && lead?.url ? <img src={lead.url} alt="" decoding="async" /> : <span className="saga-silhouette" aria-hidden="true" />}
      <div>
        <h1 id={`${listId}-title`}>{arc.title}</h1>
        {arc.tease && <p>{arc.tease}</p>}
        {locked ? <p className="saga-note">{gateAct ? `Opens when Act ${gateAct}'s key arcs are complete: ${gateDone} of ${gate.length} done.` : `Opens when ${opener ? `${sagaNames.fighter(opener.protagonistId)}'s arc` : "an earlier arc"} is complete.`}</p>
          : <p className="saga-note"><span className="saga-loan">Story loan</span> {arc.path === "finale" ? `You present the evidence. ${lead?.name} fights for your case.` : `Follow ${lead?.name}’s testimony and play their bouts.`}</p>}
        {!locked && (kept.deskItem || kept.card) && <p className="saga-note saga-kept">Carried in: {[kept.deskItem ? `Keepsake ${env.pkg.deskItems.get(kept.deskItem)?.name ?? kept.deskItem}` : "", kept.card ? `card ${sagaNames.card(kept.card)}` : ""].filter(Boolean).join(" · ")}</p>}
      </div>
    </div>
    <WorldSoFar bulletins={shelf.world ?? []} />
    {!locked && <LeadFile leadId={arc.protagonistId} starterDeck={starterDeckOf(env)} rows={(deck) => deckRows(deck)} stamps={["Story loan"]} />}
    <ol className="saga-chapters" aria-label="Chapters">
      {chapters.map((chapter, index) => {
        const art = sagaChapterArt(env.pkg.chapters.get(chapter.id)?.titleCard);
        const state = stateOf(chapter);
        const stamp = shelf.stamp(chapter.id);
        return <li key={chapter.id}>
          <button type="button" className={`saga-chapter is-${state}${chosen?.id === chapter.id ? " is-picked" : ""}`} disabled={!playable(chapter)} aria-pressed={chosen?.id === chapter.id} onClick={() => setPicked(chapter.id)}>
            {art ? <img src={art} alt="" decoding="async" loading="lazy" /> : <span className="saga-chapter-art" aria-hidden="true">{chapter.number}</span>}
            <span className="saga-chapter-text">
              <small>Chapter {chapter.number}{stamp ? <> · <em className="saga-stamp-word">{stamp}</em></> : null}</small>
              <b>{chapter.title}</b>
              <span>{chapter.bossId ? `Boss: ${sagaNames.fighter(chapter.bossId)}` : "Boss to come"}{chapter.goldStars ? ` · ${chapter.goldStars} Gold Star${chapter.goldStars === 1 ? "" : "s"}` : ""}{chapter.won && shelf.replay?.(chapter.id) ? ` · ${shelf.replay(chapter.id)}` : ""}</span>
              {state === "locked" && <span>{locked ? "Finish the arc’s unlock requirement first." : `Finish ${chapters[index - 1]?.title ?? "the previous chapter"} to open this chapter.`}</span>}
            </span>
            <em className={`saga-chapter-state is-${state}`}>{STATE_WORDS[state]}</em>
          </button>
        </li>;
      })}
    </ol>
    {stars > 0 && <p className="saga-note saga-arc-pays">{spineArc?.complete ? `Arc complete: ${stars} Gold Stars paid to ${lead?.name}.`
      : `${unwritten ? `${unwritten} of these chapters ${unwritten === 1 ? "is" : "are"} still being written. ` : ""}Finishing the arc pays ${stars} Gold Stars for ${lead?.name}, once.`}</p>}
    <div className="saga-sheet-actions is-docked">
      {savedArc && savedChapter && <button type="button" className={locked ? "saga-primary" : "saga-ghost saga-return"} onClick={() => onPlay(savedArc.id, savedChapter.id)}>Resume {savedChapter.title} · {env.pkg.arcs.get(savedArc.id)?.title}</button>}
      {(!locked || !savedChapter) && <button type="button" className="saga-primary saga-chapter-go" disabled={!chosen || locked} onClick={() => chosen && onPlay(arc.id, chosen.id)}>{locked ? "Locked" : chosen ? `${chosen.current ? "Continue" : chosen.won ? "Replay" : "Play"} chapter ${chosen.number} · ${chosen.title}` : "No chapter is playable yet"}</button>}
      {chosen && !locked && progress.current && !chosen.current && <p className="saga-note is-on-ink">This starts a new run and closes the one in progress.</p>}
    </div>
  </section>;
}
