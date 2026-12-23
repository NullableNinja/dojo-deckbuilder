// The payroll card on a match's setup (Rules & difficulty): what a win and a closed match pay before you sit down, and
// how far a win takes you on the level track. Only the play setup reads it, so it loads with that page, not the shell.
// Presentation only: the amounts come from content/packs.json earnRules and the win's forecast (app/result/win-pay.ts).
import { economy } from "./career";
import { useCareerSummary } from "./career-ui";
import { plural } from "./career-labels";
import { clearanceGoalLabel } from "./clearance-words";
import { formatAmount } from "../ui/amount";
import type { ShownWin } from "../result/win-pay";
import "./setup-payroll.css";

/** Read the configured win/close amounts used by both the fight ticket and difficulty choices. */
export function setupMeritPreview(mode: string, difficulty: string) {
  const earn = economy.packs.earnRules;
  const win = earn.matchResults.win as Record<string, number>;
  const loss = earn.matchResults.loss as Record<string, number>;
  const stages = (earn.modes.find((entry) => entry.mode === mode) as { stageMeritMultipliers?: Record<string, number> } | undefined)?.stageMeritMultipliers;
  const multiplier = stages ? 1 : (earn.difficultyMeritMultipliers as Record<string, number>)[difficulty] ?? 1;
  return { win, loss, stages, multiplier, winMerit: Math.round((win.merit ?? 0) * multiplier), lossMerit: Math.round((loss.merit ?? 0) * multiplier) };
}

/** Setup: what this table pays, before you sit down. `win`: what a win pays, in the result's own numbers
 *  (app/result/win-pay.ts): the Win row shows that one figure, its parts named under it, and its line follows. */
export function SetupPayroll({ mode, difficulty, win: forecast = null }: { mode: string; difficulty: string; win?: ShownWin | null }) {
  const summary = useCareerSummary();
  if (!summary) return null;
  const { win, loss, stages, multiplier, winMerit, lossMerit } = setupMeritPreview(mode, difficulty);
  if (summary.openDojo) return <div className="setup-payroll is-off"><b>Open Dojo is on</b><p>The full catalog is on loan, so this match pays nothing. Switch back to My Collection in the Collection to earn Merit.</p></div>;
  const progress = summary.progress;
  const winPay = forecast?.pay.merit ?? winMerit;
  const parts = forecast?.parts ?? null;
  const afterWin = Math.max(summary.merit + winPay, progress.floor);
  const winLevel = Math.max(summary.level, economy.levelFor(afterWin));
  const goal = clearanceGoalLabel(progress, true);
  return <div className="setup-payroll">
    <div className="setup-payroll-head"><b>Payroll for this match</b><span>Clearance Level {summary.level}</span></div>
    <ul>
      <li><span>Win</span><b>+{formatAmount(winPay)} Merit · {plural(win["booster-ticket"] ?? 0, "Booster Ticket")}{parts && <small className="setup-payroll-parts">{parts}</small>}</b></li>
      <li><span>Match closed</span><b>+{formatAmount(lossMerit)} Merit · {plural(loss["ticket-stub"] ?? 0, "Ticket Stub")}</b></li>
    </ul>
    {forecast && <p className="setup-payroll-win">{forecast.line}</p>}
    <p>{stages ? "Merit scales with the Boss stage you reach. " : multiplier !== 1 ? `${difficulty[0].toUpperCase()}${difficulty.slice(1)} filings pay ×${multiplier}. ` : ""}{winLevel > summary.level ? <b>A win would take you to Level {winLevel}.</b> : progress.next !== null ? (
      afterWin >= progress.next ? <b>A win would earn {goal}.</b> : <>A win leaves you {formatAmount(progress.next - afterWin)} Merit from {goal}.</>
    ) : null}</p>
  </div>;
}
