// Shared pieces of the K.O. comic lab's three concepts: a fighter standee in a named pose, the sheet's action bar
// (Share, Watch the replay, Back to the result) and the words every concept uses. Presentation only.
import { useState } from "react";
import { facingProps } from "../../cards/card-art";
import { resolveSprite, type PoseId } from "../../mat/fighter-sprites";
import type { LabFighter, LabMatch } from "./lab-matches.ts";
import { softFailure } from "../../platform/soft-failure.ts";

/** A fighter cut out of paper in one pose. `facing` right is the left-hand fighter; left mirrors the art. */
export function Standee({ fighter, pose, facing, className = "" }: { fighter: LabFighter; pose: PoseId; facing: "right" | "left"; className?: string }) {
  const sprite = resolveSprite(fighter.card, pose);
  // A fighter with no drawn fall (only a portrait or a standing pose) tips over like a paper standee.
  const tipped = pose === "ko-flat" && !["ko-flat", "knockdown", "defeat"].includes(sprite.pose ?? "");
  return <span className={`kl-standee kl-standee--${facing}${sprite.source === "portrait" ? " is-portrait" : ""}${tipped ? " is-tipped" : ""} ${className}`} data-pose={pose} aria-hidden="true">
    {sprite.url && <img src={sprite.url} alt="" draggable={false} {...facingProps(sprite.url)} />}
  </span>;
}

export const youWord = (match: LabMatch) => (match.hl.winner === match.you ? (match.auto ? "Won on Auto" : "You won") : match.hl.winner === null ? "Draw" : "You lost");

/** Words a screen reader hears for the whole piece. */
export function summaryOf(match: LabMatch) {
  const { hl, fighters } = match;
  const w = hl.winner === null ? null : fighters[hl.winner].short;
  const l = hl.loser === null ? null : fighters[hl.loser].short;
  const fin = hl.finisher ? `${match.cardName(hl.finisher.card)} for ${hl.finisher.damage}` : "the last exchange";
  return `${youWord(match)}. ${hl.headline}. ${w} knocked out ${l} in round ${hl.rounds} with ${fin}${match.location ? ` at ${match.location}` : ""}.`;
}

/** Up to three stat callouts, strongest story first. Every number carries its word. */
export function callouts(match: LabMatch): { big: string; word: string; note: string }[] {
  const { hl, fighters } = match;
  const out: { big: string; word: string; note: string }[] = [];
  if (hl.low?.comeback && hl.winner !== null) out.push({ big: `${hl.low.hp} HP`, word: "Lowest point", note: `${fighters[hl.winner].short}, round ${hl.low.round}` });
  if (hl.biggest) out.push({ big: `−${hl.biggest.damage}`, word: "Biggest hit", note: `${match.cardName(hl.biggest.card)}, round ${hl.biggest.round}` });
  if (hl.turn && out.length < 3) out.push({ big: `R${hl.turn.round}`, word: "The turn", note: `${fighters[hl.turn.attacker].short} goes ahead for good` });
  if (out.length < 3 && hl.winner !== null) out.push({ big: `${hl.finish.hp[hl.winner]} HP`, word: "Left standing", note: `${fighters[hl.winner].short} after ${hl.rounds} rounds` });
  if (out.length < 3) out.push({ big: `${hl.rounds}`, word: "Rounds", note: match.location ?? "the dojo" });
  return out.slice(0, 3);
}

/** The sheet's actions: one primary (Share), two quiet ones. Every target is at least 44 px. */
export function SheetActions({ match, shareLabel = "Share" }: { match: LabMatch; shareLabel?: string }) {
  const [shared, setShared] = useState<string | null>(null);
  const share = async () => {
    const text = `${match.hl.headline}. ${match.hl.deck} #DojoDeckbuilder`;
    try {
      if (navigator.share) { await navigator.share({ title: match.hl.headline, text }); setShared("Shared"); return; }
      await navigator.clipboard?.writeText(text);
      setShared("Copied to your clipboard");
    } catch (error) { softFailure("lab-comic-share", error); setShared("Not shared"); }
  };
  return <div className="kl-actions">
    <button type="button" className="kl-btn kl-btn--primary" onClick={share}><span aria-hidden="true">↗</span> {shareLabel}</button>
    <button type="button" className="kl-btn"><span aria-hidden="true">▶</span> Watch the replay</button>
    <button type="button" className="kl-btn kl-btn--quiet"><span aria-hidden="true">‹</span> Result</button>
    <span className="kl-actions-note" role="status" aria-live="polite">{shared ?? ""}</span>
  </div>;
}
