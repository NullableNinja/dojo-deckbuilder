// "Your fighter finished the bout." (docs/auto-battle-plan.md §1, §3.7): the paper card that shows the result of a bout
// Auto finished. On the mat it sits over the arena before the K.O. moment; on any other page it is the result face of
// the live bout pop-up (app/mat/live-bout-dock.tsx, docs/auto-battle-reel-plan.md §3.7). See the result opens the result
// certificate; Watch it back opens the bout reel. Light on purpose: no engine here, and the reel loads only when asked for.
import { lazy, Suspense, useEffect, useId, useRef, type ReactNode } from "react";
import type { FinishedAway } from "./auto-finished.ts";
import { finishedSummary, type FinishedFacts } from "./auto-finished-facts.ts";
import { queueLaunch } from "../play/launch-queue";
import { navigate } from "../shell/routing";
import "./auto-finished.css";

const AutoReel = lazy(() => import("./auto-reel"));

export const FINISHED_WORDS = { title: "Your fighter finished the bout.", away: "While you were away", watched: "Auto played it out", awayWhy: "You left with Auto on (a reload counts), so Auto finished it from the seed: the same ending, at the Auto Merit share.", seeResult: "See the result", watchBack: "Watch it back", done: "Done" } as const;

/** Where the card sits: over the mat's arena, or in the live bout pop-up (which has its own live region and Done). */
type FinishedPlacement = "mat" | "reel";

/** The card itself: the result, the round, your HP left, what it paid and the Merit split. */
export function AutoFinishedCard({ facts, placement, onSee, onWatch, onDismiss, autoFocus = placement === "mat", eyebrow = FINISHED_WORDS.away, children }: { facts: FinishedFacts; placement: FinishedPlacement; onSee: () => void; onWatch?: () => void; onDismiss?: () => void; autoFocus?: boolean; eyebrow?: string; children?: ReactNode }) {
  const titleId = useId();
  const seeRef = useRef<HTMLButtonElement>(null);
  const inReel = placement === "reel";
  useEffect(() => { if (autoFocus) seeRef.current?.focus(); }, [autoFocus]);
  return <section className={`auto-finished auto-finished--${placement}`} role="region" aria-labelledby={titleId}>
    {!inReel && <span className="auto-finished-tape" aria-hidden="true">Auto</span>}
    <span className="eyebrow">{eyebrow}</span>
    <h2 id={titleId}>{FINISHED_WORDS.title}</h2>
    {!inReel && <p className="sr-only" role="status">{FINISHED_WORDS.title} {finishedSummary(facts)}</p>}
    <div className="auto-finished-body" aria-hidden="true">
      <b className={`auto-finished-stamp is-${facts.won ? "won" : "lost"}`}>{facts.won ? "Won" : "Lost"}</b>
      <dl>
        <div><dt>Round</dt><dd>{facts.round}</dd></div>
        <div><dt>HP left</dt><dd>{facts.hp}<small>/{facts.maxHp}</small></dd></div>
        {facts.merit !== null && <div><dt>Paid</dt><dd>{facts.merit}<small> Merit</small></dd></div>}
      </dl>
    </div>
    <MeritSplitLine words={facts.split} className="auto-finished-split" />
    {eyebrow === FINISHED_WORDS.away && <p className="auto-finished-why">{FINISHED_WORDS.awayWhy}</p>}
    {children}
    <div className="auto-finished-actions">
      <button ref={seeRef} type="button" className="auto-start" onClick={onSee}>{FINISHED_WORDS.seeResult}</button>
      {onWatch && <button type="button" className="auto-cancel" onClick={onWatch}>{FINISHED_WORDS.watchBack}</button>}
      {onDismiss && inReel && <button type="button" className="auto-cancel auto-finished-done" onClick={onDismiss}>{FINISHED_WORDS.done}</button>}
    </div>
    {onDismiss && !inReel && <button type="button" className="auto-finished-close" onClick={onDismiss} aria-label="Dismiss: your fighter finished the bout">×</button>}
  </section>;
}

/** The Merit split as its own line on a receipt, a certificate or the card ("Auto played 6 of 8 turns: 81% of Merit"). */
function MeritSplitLine({ words, className = "auto-merit-split" }: { words: string | null; className?: string }) {
  return words ? <p className={className}><b aria-hidden="true">Split</b>{words}</p> : null;
}

/** "Watch it back": the bout reel of a finished save, loaded on demand. */
export function AutoReelLayer({ saved, onClose }: { saved: FinishedAway["saved"] | null; onClose: () => void }) {
  return saved ? <Suspense fallback={null}><AutoReel saved={saved} onClose={onClose} /></Suspense> : null;
}

/** The result certificate of a finished save: the mat opens it from the save (the payroll shows what was filed). */
export function openFinishedResult(saved: FinishedAway["saved"]) {
  const { setup } = saved;
  queueLaunch({
    resultOnly: true,
    mode: setup.mode, fighterId: setup.fighters[0], opponentId: setup.fighters[1] ?? setup.fighters[0],
    ...(setup.rosters ? { team: setup.rosters[0], opponentTeam: setup.rosters[1] } : {}),
    ...(setup.characterCards ? { characterCards: setup.characterCards } : {}),
    // An ordinary match has no event; its rematch then starts a new Quick Duel as usual.
    seed: setup.seed, table: setup.table ?? {}, difficulty: setup.difficulty ?? "certified",
    ...(setup.event ? { event: setup.event, restore: saved } : { restore: saved }),
  });
  navigate({ page: "playtest" });
}
