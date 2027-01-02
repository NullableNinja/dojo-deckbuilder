// Arc complete (framework S14, SM2-097, SM2-150, SM2-218): the lead's whole arc is won. The Gold Stars the arc pays (the
// first time), the Keepsake retired with the arc, and the hand-off: the next lead, their tease, and the button that
// opens their chapter with the perspective switch ("Crossed Paths"). What is granted and what is next are the engine's
// (recordChapterResult's grants, saga.mjs arcHandoff); this screen only shows them.
import { useEffect, useRef, type ReactNode } from "react";
import { seedFromText } from "../../engine/run/seeds.mjs";
import { CampaignCelebration } from "../ui/campaign-celebration";
import { navigate } from "../shell/routing";
import { LockedEntry, useOpensAt } from "../play/mode-link";
import { goldStarUse } from "../career/gold-star-words.ts";
import { sagaNames, sagaSprite } from "./story-assets";
import { actNotices, type ActPageView, type OpenedAct } from "./story-act-page.ts";
import { scrollPageTo } from "../ui/page-scroll";
import { COMING_SOON_NEXT_STEP } from "./story-docket-words.ts";

export type ArcCompleteView = {
  arcId: string; title: string; protagonistId: string;
  /** The Gold Stars the arc's completion paid now (0 when it was paid before). */
  stars: number;
  /** The Keepsake Desk Item retired with the arc (kept on the arc's record; it starts no later chapter), by name. */
  retired: string | null;
  handoff: { protagonistId: string; title: string; tease: string | null; stamp: string | null } | null;
  /** The acts this completion opened (engine actsOpened), each with how many of its arcs are open now, or coming soon. */
  opened: OpenedAct[];
  /** The Night Book page of the act this completion closed (package `saga.actPages`), shown first; null otherwise. */
  filed: ActPageView | null;
  /** What is still being written (comingSoonLine), said in the words the receipt uses; null when nothing is. */
  comingSoon: string | null;
};

/** `extra`: the run's own notes for this screen (a first completion's foil), kept inside the paper, above the docked actions. */
export function SagaArcComplete({ view, onMeet, onForge, onChapters, extra }: { view: ArcCompleteView; onMeet: () => void; onForge: () => void; onChapters: () => void; extra?: ReactNode }) {
  const hero = sagaSprite(view.protagonistId, "victory");
  const next = view.handoff ? sagaSprite(view.handoff.protagonistId, "ready-stance") : null;
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The Forge opens at a Clearance Level of its own: before then the button says when, not a gate page.
  const forgeOpensAt = useOpensAt({ page: "forge" });
  // The next act is not playable yet: point at what is (the Saga's filed cases to replay, the Ladder), never into it.
  const waiting = view.opened.some((act) => act.comingSoon);
  // The paper reads from its top: the page scrolls there and focus moves to the heading.
  useEffect(() => { scrollPageTo(0); headingRef.current?.focus({ preventScroll: true }); }, []);
  return <section className="saga-arc-complete" aria-labelledby="saga-arc-complete-title">
    {view.stars > 0 && <CampaignCelebration seed={seedFromText(view.arcId)} />}
    <div className="saga-arc-complete-paper">
      <span className="saga-eyebrow">{sagaNames.fighter(view.protagonistId)} · arc complete</span>
      <h1 id="saga-arc-complete-title" ref={headingRef} tabIndex={-1}>{view.title}</h1>
      <figure className="saga-arc-hero">
        {hero.url ? <img src={hero.url} alt="" decoding="async" /> : <span className="saga-silhouette" aria-hidden="true" />}
        <b className="saga-receipt-stamp is-won" aria-hidden="true">Complete</b>
      </figure>
      {view.stars > 0 ? <p className="saga-receipt-stars"><b>+ {view.stars} Gold Stars</b> for {sagaNames.fighter(view.protagonistId)}, {goldStarUse(forgeOpensAt)} (first time)</p>
        : <p className="saga-receipt-stars is-none">This arc's Gold Stars were paid when it was first completed.</p>}
      {view.retired && <p className="saga-note">Keepsake retired with the arc: {view.retired}</p>}
      {actNotices(view.opened, Boolean(view.handoff && next)).map(({ act, arcs, comingSoon }) => <p className="saga-act-opened" key={act}>{comingSoon
        ? <><b>{view.comingSoon ?? `Act ${act}: coming soon`}</b> {COMING_SOON_NEXT_STEP}.</>
        : <><b>Act {act} is open</b> {arcs} new {arcs === 1 ? "arc" : "arcs"} on the Saga.</>}</p>)}
      {view.handoff && next && <div className="saga-handoff">
        {next.url ? <img src={next.url} alt="" decoding="async" /> : <span className="saga-silhouette" aria-hidden="true" />}
        <div>
          <span className="saga-eyebrow">Next lead</span>
          <b>{next.name}</b>
          <span>{view.handoff.title}</span>
          {view.handoff.tease && <q>{view.handoff.tease}</q>}
          {view.handoff.stamp && <em className="saga-stamp-word">{view.handoff.stamp}</em>}
        </div>
      </div>}
      {extra}
    </div>
    <div className="saga-sheet-actions is-docked">
      {view.handoff && next ? <button type="button" className="saga-primary" onClick={onMeet}>Meet {next.name}</button>
        : <button type="button" className="saga-primary" onClick={onChapters}>{waiting ? "Replay a case" : "Back to the Saga"}</button>}
      {!view.handoff && waiting && <button type="button" className="saga-ghost" onClick={() => navigate({ page: "fieldtest" })}>Corporate Ladder</button>}
      {forgeOpensAt === null ? <button type="button" className="saga-ghost" onClick={onForge}>Forge</button> : <LockedEntry level={forgeOpensAt}>Forge</LockedEntry>}
      {view.handoff && <button type="button" className="saga-ghost" onClick={onChapters}>Back to the Saga</button>}
    </div>
  </section>;
}
