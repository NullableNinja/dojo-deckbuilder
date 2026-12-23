// Shared career presentation: the Clearance Level ring, a one-line summary of where the player stands,
// and what the next level pays. The header, Field Agent panel, Home and the Collection page all read it
// (the setup's payroll card is app/career/setup-payroll.tsx), so the progression feels like one system. Presentation only: the numbers come from the
// career store (app/career/career.ts) and the level track in content/packs.json.
import { useMemo, type ReactNode } from "react";
import { careerStore, currencyName, economy } from "./career";
import { summarizeCareer, type CareerSummary } from "./career-summary";
import { useCareer } from "./use-career";
import "./career-ui.css";
import { ticketActionLabel } from "./career-labels";
import { LevelMeter, milestoneLine } from "./level-meter";
import { clearanceGoalLabel } from "./clearance-words";
import { packsLockedAt } from "../play/mode-gate";
import { setDayFloor } from "../today/local-day";
import { formatAmount } from "../ui/amount";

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

