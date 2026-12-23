// Shared career presentation: the Clearance Level ring, a one-line summary of where the player stands,
// and what the next level pays. The header, Field Agent panel, Home, setup and the Collection page all
// read it, so the progression feels like one system. Presentation only: the numbers come from the
// career store (app/career/career.ts) and the level track in content/packs.json.
import { useMemo, type ReactNode } from "react";
import { careerStore, currencyName, economy } from "./career";
import { summarizeCareer, type CareerSummary } from "./career-summary";
import { useCareer } from "./use-career";
import "./career-ui.css";
import { plural, ticketActionLabel } from "./career-labels";
import { LevelMeter, milestoneLine } from "./level-meter";
import { clearanceGoalLabel } from "./clearance-words";
import { packsLockedAt } from "../play/mode-gate";
import { setDayFloor } from "../today/local-day";
import { formatAmount } from "../ui/amount";
import type { ShownWin } from "../result/win-pay";

// Every daily gate reads "today" no earlier than the latest day this career has filed (app/today/local-day.ts).
setDayFloor(() => careerStore.get().state?.latestDay);

export function useCareerSummary(): CareerSummary | null {
  const snapshot = useCareer();
  return useMemo(() => summarizeCareer(snapshot), [snapshot]);
}

/** A circular progress ring around anything (an avatar, a number). The ring is decoration; the text carries the meaning. */
export function CareerRing({ fraction, size = 56, stroke = 4, children, className = "" }: { fraction: number; size?: number; stroke?: number; children?: ReactNode; className?: string }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return <em className={`career-ring ${className}`} style={{ width: size, height: size }}>
    <svg aria-hidden="true" viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
      <circle className="career-ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" />
      <circle className="career-ring-fill" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - fraction)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
    <em className="career-ring-inner">{children}</em>
  </em>;
}

/** The ticket and stub holdings in one phrase. */
export function holdingsText(summary: CareerSummary) {
  const tickets = `${summary.tickets} Booster Ticket${summary.tickets === 1 ? "" : "s"}`;
  return `${tickets} · ${summary.stubs}/${summary.stubRate} stubs`;
}

/** Home: the career as a call to action: where you stand, the next three levels, tickets ready to open. */
export function CareerBand({ summary, onGo }: { summary: CareerSummary; onGo: (page: "collection" | "cards" | "playtest") => void }) {
  const state = careerStore.get().state;
  const upcoming = state ? economy.upcomingMilestones(state, 3) : [];
  // A player below the Collection's level (the Pack Counter) keeps their tickets for later: no button that leads to a locked page.
  const packsAt = packsLockedAt();
  const canOpen = summary.tickets > 0 && packsAt === null;
  const progress = summary.progress;
  const headline = summary.tickets > 0
    ? `${summary.tickets} Booster ${summary.tickets === 1 ? "Ticket is" : "Tickets are"} ${packsAt ? "kept safe for later." : "waiting to be opened."}`
    : summary.level === 1 && summary.merit === 0 ? "Win or finish a match to start your record."
    : progress.next === null ? `Clearance Level ${progress.level} is the top of the track.`
    : `${formatAmount(progress.span - progress.into)} Merit to ${clearanceGoalLabel(progress, true)}.`;
  return <section className="shell home-block career-band" aria-labelledby="career-band-title">
    <header className="home-block-head"><span className="home-block-tab" aria-hidden="true" /><div><h2 id="career-band-title">Your dojo record.</h2><p>{headline}</p></div></header>
    <div className="career-band-card">
      <CareerRing fraction={summary.fraction} size={104} stroke={8} className="career-band-ring"><b>{summary.level}</b><small>Level</small></CareerRing>
      <div className="career-band-main">
        <b className="career-band-title">Clearance Level {summary.level} · {summary.diploma}</b>
        {state && <LevelMeter state={state} compact underHeading />}
        <span className="career-band-merit">{summary.stubs}/{summary.stubRate} stubs · {summary.sheets} {currencyName("foil-sheet", summary.sheets)} · {summary.owned}/{summary.total} cards collected</span>
        <ul className="career-band-next" aria-label="Coming up">{upcoming.map((entry) => <li key={entry.key}><b>{entry.quarter === null ? `Lv ${entry.level}` : `${entry.quarter}%`}</b><span>{milestoneLine(entry).replace(/^[^:]*: /, "")}</span></li>)}</ul>
      </div>
      <div className="career-band-actions">
        {canOpen && <button type="button" className="button primary" onClick={() => onGo("collection")}>{ticketActionLabel(careerStore.get().state, summary.tickets)} →</button>}
        <button type="button" className={`button ${canOpen ? "ghost" : "primary"}`} onClick={() => onGo(packsAt ? "playtest" : "collection")}>{packsAt ? "Earn Merit: play" : "See the Collection"} →</button>
        {!canOpen && !packsAt && <button type="button" className="button ghost" onClick={() => onGo("playtest")}>Earn Merit: play</button>}
      </div>
    </div>
  </section>;
}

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
