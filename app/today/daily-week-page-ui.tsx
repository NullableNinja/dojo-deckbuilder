// The Daily Bout desk's weekly binder page (app/today/daily-week-page.ts): this week's seven pockets, each taped with the
// card earned that day, and the brass Certified stamp by the heading at five of seven. The desk route mounts it only
// while its earn rule is switched on (app/today/daily-desk.tsx).
import { useEffect } from "react";
import { useCareer } from "../career/use-career";
import { grantWords } from "./job-pay.ts";
import { browserRewardCareer } from "./daily-reward-career.ts";
import { certifyWeekPage } from "./daily-week-certify.ts";
import { nextTurn, readWeekPage, returnWords, rotationDays, weekdayLabel, weekPageReward, type Pocket } from "./daily-week-page.ts";
import { dayLabel } from "./daily-bout.ts";
import "./daily-week-page.css";

const POCKET_WORDS: Record<Pocket["state"], string> = { filed: "Filed", missed: "Missed", today: "Today", ahead: "Not yet" };

function PocketSlip({ pocket }: { pocket: Pocket }) {
  return <li className={`daily-week-pocket is-${pocket.state}`} aria-current={pocket.state === "today" ? "date" : undefined}>
    <span className="daily-week-day">{weekdayLabel(pocket.day)} <small>{dayLabel(pocket.day)}</small></span>
    {pocket.state === "filed" && <span className="tape-strip daily-week-tape" aria-hidden="true" />}
    {pocket.card && <b className="daily-week-card">{pocket.card}</b>}
    <small className="daily-week-state">{POCKET_WORDS[pocket.state]}</small>
  </li>;
}

/** Why a missed day costs nothing: the card is not gone, and each says when it is back (worked out, never a fixed phrase). */
function MissedNote({ missed }: { missed: Pocket[] }) {
  if (!missed.length) return null;
  return <div className="daily-week-missed">
    <p>A missed card isn't gone: every card comes round again in the {rotationDays().toLocaleString()}-day rotation.</p>
    <ul>{missed.map((pocket) => <li key={pocket.day}><b>{pocket.card}</b> is back in {returnWords(pocket.day, nextTurn(pocket.day))}.</li>)}</ul>
  </div>;
}

/** The goal line, or what a certified page filed. A page whose rule grants nothing still reads as a sentence. */
function goalWords(certified: boolean, certifyAt: number, days: number, reward: string) {
  if (certified) return reward ? `${reward[0].toUpperCase()}${reward.slice(1)} is filed to your career.` : "The page is certified.";
  return `File ${certifyAt} of the week's ${days} Daily Bout cards and the page is certified${reward ? `: ${reward}` : ""}. A missed day doesn't break it.`;
}

export function DailyWeekPage({ today }: { today: number }) {
  useCareer();
  const page = readWeekPage(browserRewardCareer().wasPaid, today);
  // A page that reached its count before the switch was turned on is certified when it is next seen (paid once a week).
  const due = !page.certified && page.filed >= page.certifyAt;
  useEffect(() => { if (due) certifyWeekPage(browserRewardCareer(), today); }, [due, today]);
  const reward = grantWords(weekPageReward(), "");
  const missed = page.pockets.filter((pocket) => pocket.state === "missed");
  return <section className="daily-panel daily-week" aria-labelledby="daily-week-title">
    <span className="eyebrow">This week's page</span>
    <h2 id="daily-week-title" className="daily-week-title">{page.filed} of {page.pockets.length} cards filed{page.certified && <span className="daily-week-stamp">Certified</span>}</h2>
    <p className="daily-week-goal">{goalWords(page.certified, page.certifyAt, page.pockets.length, reward)}</p>
    <ol className="daily-week-pockets" aria-label="Monday to Sunday">{page.pockets.map((pocket) => <PocketSlip key={pocket.day} pocket={pocket} />)}</ol>
    <MissedNote missed={missed} />
  </section>;
}
