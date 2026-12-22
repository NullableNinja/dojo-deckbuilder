// The chapter receipt (framework S13, SM2-153): win or loss, the run filed as a paper receipt: rolls, laps, spaces, the
// route, the bouts and how they were played, the goal, the level and perks, events, Desk Items, and the Gold Stars a
// first clear pays. Every fact is the engine's runReceipt (saga-view receiptView).
import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { sagaNames } from "./story-assets";
import { goldStarUse } from "../career/gold-star-words.ts";
import { useOpensAt } from "../play/mode-link";
import { receiptView, type RunEnv, type RunState } from "./story-view.ts";
import { scrollPageTo } from "../ui/page-scroll";
import "./story-receipt-phone.css";

/**
 * `granted`: the Gold Stars the Saga paid when it filed this run (a replay of a cleared chapter pays none); null shows
 * what a first clear pays. `covered`: a reel or pop-up is still open over it (a watched bout that ended the run).
 */
export function SagaReceipt({ env, state, granted = null, shardFiled = null, onNext, nextLabel, onBoard, extra, covered = false }: { env: RunEnv; state: RunState; granted?: number | null; shardFiled?: boolean | null; onNext: () => void; nextLabel: string; onBoard?: () => void; extra?: ReactNode; covered?: boolean }) {
  const receipt = receiptView(env, state, sagaNames);
  const stars = granted ?? receipt.goldStars;
  const forgeOpensAt = useOpensAt({ page: "forge" });
  // The shard the run proposed, said only when the Saga filed it (none once a chapter is cleared or its shards are in).
  const shard = Boolean(receipt.consolation?.shard) && shardFiled !== false;
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The paper reads from its top: the page scrolls there and focus moves to the heading, once nothing covers it (a
  // heading behind an open modal reel can't take focus, which would leave it on the page body when the reel closes).
  useEffect(() => {
    if (covered) return;
    scrollPageTo(0);
    headingRef.current?.focus({ preventScroll: true });
  }, [covered]);
  const rows: [string, string][] = [
    ["Rolls", String(receipt.rolls)], ["Laps", String(receipt.laps)], ["Spaces", String(receipt.spacesVisited)],
    ["Bouts", receipt.boutsLine],
    ...(receipt.meritTotal === null ? [] : [["Career Merit", `+${receipt.meritTotal}`] as [string, string]]),
    ...(receipt.goal ? [["Goal", `${receipt.goal.done ? "Done" : receipt.goal.count ? `${receipt.goal.progress} of ${receipt.goal.count}` : "Not met"} · ${receipt.goal.label}`] as [string, string]] : []),
    ["Tier", `${receipt.level} (${receipt.levelUps} tier-up${receipt.levelUps === 1 ? "" : "s"})`],
    ["Perks", receipt.perkNames.join(", ") || "none"],
    ["Events", String(receipt.events.length)],
    // Every pick counts here (events, tier-ups, shops, training, an elite's reward), so it is its own row.
    ["Choices", String(receipt.choices)],
    ["Desk Items", receipt.deskItemNames.join(", ") || "none"],
    ["Deck", `+${receipt.cardsAdded.length} / −${receipt.cardsRemoved.length} cards`],
  ];
  return <section className={`saga-receipt${receipt.won ? " is-won" : " is-lost"}`} aria-labelledby="saga-receipt-title">
    <div className="saga-receipt-paper">
      {receipt.won && <Suspense fallback={null}><ChapterConfetti seed={receipt.number} /></Suspense>}
      <span className="saga-eyebrow">Chapter {receipt.number} · {receipt.won ? "filed" : "closed"}</span>
      <h1 id="saga-receipt-title" ref={headingRef} tabIndex={-1}>{receipt.title}</h1>
      <p className="saga-receipt-who">{receipt.protagonist}</p>
      <b className={`saga-receipt-stamp is-${receipt.won ? "won" : "lost"}`} aria-hidden="true">{receipt.won ? "Won" : "Lost"}</b>
      <dl>{rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      <p className="saga-receipt-route"><span>Route</span><span className="saga-receipt-dots" role="img" aria-label={`${receipt.route.length} spaces landed on`}>{receipt.route.map((id: string) => <i key={id} />)}</span></p>
      {receipt.won && stars > 0 && <p className="saga-receipt-stars"><b>+ {stars} Gold Star{stars === 1 ? "" : "s"}</b> for {receipt.protagonist}, {goldStarUse(forgeOpensAt)}</p>}
      {receipt.won && stars === 0 && <p className="saga-receipt-stars is-none">Gold Stars for this chapter were paid on its first clear.</p>}
      {!receipt.won && <p className="saga-receipt-stars is-none">No Gold Stars this time.{receipt.consolation ? ` Your next try starts with ${receipt.consolation.xp} XP${receipt.consolation.spareUniforms ? " and a spare uniform" : ""}${shard ? ", and a Gold Star shard is filed toward the next one" : ""}.` : ""}</p>}
      <p className="saga-receipt-case">Case {receipt.caseLabel}</p>
    </div>
    {extra}
    <div className="saga-sheet-actions is-docked">
      <button type="button" className="saga-primary" onClick={onNext}>{nextLabel}</button>
      {onBoard && <button type="button" className="saga-ghost" onClick={onBoard}>Back to the chapters</button>}
    </div>
  </section>;
}

/** Paper confetti over a won chapter's receipt (app/story/story-confetti.tsx), loaded only when a chapter is won. */
const ChapterConfetti = lazy(() => import("./story-confetti"));
