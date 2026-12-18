// The Ladder's floor copy on the page (app/ladder/ladder-floor-copy.ts): the run badges, the Floor 1 first-time
// briefing, each floor's briefing line, the boss dossier and the floor-cleared note. Presentation only.
import { useShellHold } from "../shell/shell-busy-hooks";
import { useFirstVisit } from "../ui/first-visit";
import { badgeArt, BADGE_WORDS, bossPortrait, floorCopy, type BadgeId } from "./ladder-floor-copy";
import "./ladder-floor-ui.css";

/** One of the four run badges, with its words for screen readers (and as the fallback if the art is missing). */
export function RunBadge({ id, className = "" }: { id: BadgeId; className?: string }) {
  const art = badgeArt(id);
  return art ? <img className={`ladder-badge ${className}`} src={art} alt={BADGE_WORDS[id]} width={320} height={320} /> : <b className={`ladder-badge is-words ${className}`}>{BADGE_WORDS[id]}</b>;
}

/** The floor's briefing line, under its story intro. Floor 1 opens as a first-time card until it is dismissed once. */
export function FloorRules({ floorIndex }: { floorIndex: number }) {
  const copy = floorCopy(floorIndex);
  const [firstTime, dismiss] = useFirstVisit("ladder-floor-1-briefing");
  useShellHold("intro", Boolean(copy) && floorIndex === 0 && firstTime); // cosmetic news waits behind the briefing
  if (!copy) return null;
  if (floorIndex === 0 && firstTime) return <aside className="ladder-first-briefing" aria-labelledby="ladder-first-briefing-title">
    <RunBadge id="temporary-badge" />
    <div><span className="eyebrow">First day on the Ladder</span><h3 id="ladder-first-briefing-title">{copy.name}: how the climb works</h3><p>{copy.briefing}</p>
      <button type="button" className="button ghost" onClick={dismiss}>Got it</button></div>
  </aside>;
  return <p className="ladder-floor-rules">{copy.briefing}</p>;
}

/** The floor boss's dossier on its bout: the portrait, the boss's title and what the floor's file says. */
export function BossDossier({ floorIndex }: { floorIndex: number }) {
  const copy = floorCopy(floorIndex);
  if (!copy) return null;
  const art = bossPortrait(floorIndex);
  return <section className="ladder-dossier" aria-label={`Boss dossier: ${copy.bossTitle}`}>
    {art && <img src={art} alt="" width={480} height={480} />}
    <div><span className="eyebrow">Boss dossier</span><b>{copy.bossTitle}</b><p>{copy.bossDossier}</p></div>
  </section>;
}

/** Arriving on a new floor: the floor below's cleared line and its stamp (Floor 1's is the probation seal). */
export function FloorClearedNote({ floorIndex }: { floorIndex: number }) {
  const below = floorCopy(floorIndex - 1);
  if (!below) return null;
  return <p className="ladder-cleared-note" role="status">
    <RunBadge id={floorIndex === 1 ? "probation-passed-seal" : "floor-cleared-stamp"} />
    <span><b>{floorIndex === 1 ? "Probation passed" : `Floor ${floorIndex} cleared`}</b> {below.clearedLine}</span>
  </p>;
}
