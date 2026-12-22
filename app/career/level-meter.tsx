// The Clearance Level meter with its quarter milestones (owner, Dec 11): a bar to the next level with a marker at 25%,
// 50% and 75% (filled once paid), and the next reward in words. Shared by the Collection, Home, the locked-mode page and
// the payroll, with Merit only (paid, not counted toward the level) noted under the bar. Presentation only: the numbers
// come from engine/economy/collection.mjs progressOf and upcomingMilestones.
import { economy, type CareerState, type Milestone } from "./career";
import { rewardLabel, surpriseLabels } from "./career-labels";
import { clearanceGoalLabel, meritOnlyNote } from "./clearance-words";
import "./level-meter.css";
import { Term } from "../ui/term-lazy";

const QUARTER_WORDS: Record<number, string> = { 25: "A quarter of the way", 50: "Halfway", 75: "Three quarters of the way" };

/** Where a quarter milestone of `level` sits, in words: "Halfway to Level 8". */
export const quarterWhere = (level: number, quarter: number) => `${QUARTER_WORDS[quarter] ?? `${quarter}% of the way`} to Level ${level + 1}`;

/** "Halfway to Level 8: 1 Booster Ticket" or "Level 8: Something new opens, ...", in words. A mode is never named
 *  before it opens (app/career/career-labels.ts surpriseLabels). */
export function milestoneLine(milestone: Milestone) {
  const where = milestone.quarter === null ? `Level ${milestone.level}` : quarterWhere(milestone.level, milestone.quarter);
  const rewards = surpriseLabels(milestone.rewards.filter((reward) => !(reward.kind === "unlock-character" && reward.comingSoon))).slice(0, 3);
  return `${where}: ${rewards.join(", ")}`;
}

/** `underHeading`: the meter sits under a "Clearance Level N" heading of its own, so it names where the bar leads instead.
 *  `simple` (the ID card; the owner, Dec 12: "a lot of words that I don't know need to be there"): one line, "115 / 300
 *  Merit to Level 3", the bar, and the next reward. Every label counts the Merit inside the level, as the bar fills
 *  (design study W1-17), and past the last level it leads to the next bonus, never "Level 31". What counts as Merit only is in the Merit term slip (tap "Merit"). */
export function LevelMeter({ state, compact = false, underHeading = false, simple = false, meritHelp = "inline" }: { state: CareerState; compact?: boolean; underHeading?: boolean; simple?: boolean; meritHelp?: "inline" | "row" }) {
  const progress = economy.progressOf(state);
  const next = economy.upcomingMilestones(state, 1)[0] ?? null;
  const bonus = progress.maxed && progress.next !== null
    ? economy.packs.levelTrack.afterFinalLevel.rewards.map(rewardLabel).join(" and ")
    : null;
  const pct = progress.span ? Math.max(0, Math.min(100, (progress.into / progress.span) * 100)) : 100;
  const left = next ? Math.max(0, next.merit - Math.max(state.merit, progress.floor)) : null;
  const goal = clearanceGoalLabel(progress);
  const shortGoal = clearanceGoalLabel(progress, true);
  if (simple) return <div className="level-meter is-compact is-simple">
    <div className="level-meter-head">{progress.next !== null
      ? <span><Term id="merit">{progress.into.toLocaleString()} / {progress.span.toLocaleString()} Merit to {shortGoal}</Term></span>
      : <span><Term id="merit">{state.merit.toLocaleString()} Merit · top of the track</Term></span>}</div>
    {progress.next !== null && <div className="level-meter-bar" role="progressbar" aria-label={`Merit toward ${goal}`} aria-valuemin={0} aria-valuemax={progress.span || 1} aria-valuenow={Math.min(progress.into, progress.span || 1)} aria-valuetext={`${Math.round(pct)} per cent of the way to ${shortGoal}`}>
      <i className="level-meter-fill" style={{ width: `${pct}%` }} />
      {progress.quarters.map((mark) => <span key={mark.quarter} className={`level-meter-mark${mark.claimed ? " is-paid" : ""}`} style={{ left: `${mark.quarter}%` }} aria-hidden="true" />)}
    </div>}
    {next && <p className="level-meter-next"><span className="eyebrow">Next reward</span> {milestoneLine(next)}</p>}
    {bonus && <p className="level-meter-next"><span className="eyebrow">Next bonus</span> {bonus}</p>}
  </div>;
  return <div className={`level-meter${compact ? " is-compact" : ""}`}>
    <div className="level-meter-head">
      <b>{underHeading && !progress.maxed ? `Toward Level ${progress.level + 1}` : `Clearance Level ${progress.level}`}</b>
      {progress.next !== null && <span>{meritHelp === "row" ? `${progress.into.toLocaleString()} / ${progress.span.toLocaleString()} Merit to ${shortGoal}` : <Term id="merit">{progress.into.toLocaleString()} / {progress.span.toLocaleString()} Merit to {shortGoal}</Term>}</span>}
    </div>
    <div className="level-meter-bar" role="progressbar" aria-label={`Merit toward ${goal}`} aria-valuemin={0} aria-valuemax={progress.span || 1} aria-valuenow={Math.min(progress.into, progress.span || 1)} aria-valuetext={`${Math.round(pct)} per cent of the way to ${shortGoal}`}>
      <i className="level-meter-fill" style={{ width: `${pct}%` }} />
      {progress.quarters.map((mark) => <span key={mark.quarter} className={`level-meter-mark${mark.claimed ? " is-paid" : ""}`} style={{ left: `${mark.quarter}%` }} aria-hidden="true" title={`${mark.quarter}%: ${mark.rewards.map(rewardLabel).join(", ")}`} />)}
    </div>
    {meritHelp === "row" && <div className="level-meter-help"><Term id="merit">How Merit works</Term></div>}
    {meritOnlyNote(state, compact) && <p className="level-meter-only">{meritOnlyNote(state, compact)}</p>}
    {next && <p className="level-meter-next"><span className="eyebrow">Next reward{left ? ` · ${left.toLocaleString()} Merit` : ""}</span> {milestoneLine(next)}</p>}
    {bonus && <p className="level-meter-next"><span className="eyebrow">Next bonus · {(progress.span - progress.into).toLocaleString()} Merit</span> {bonus}</p>}
  </div>;
}
