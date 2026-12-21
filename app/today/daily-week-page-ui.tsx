// The Daily Bout desk's weekly binder page (app/today/daily-week-page.ts): this week's seven pockets, each taped with the
// card earned that day, and the brass Certified stamp by the heading at five of seven. The desk mounts it only while its
// earn rule is switched on (app/today/daily-bout-ui.tsx).
import { useCareer } from "../career/use-career";
import { grantWords } from "./job-pay.ts";
import { browserRewardCareer } from "./daily-reward-career.ts";
import { nextTurn, readWeekPage, rotationDays, weekdayLabel, weekPageReward, yearsAway, type Pocket } from "./daily-week-page.ts";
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

/** Why a missed day costs no streak: the card is not gone, it comes round again, years from now (said plainly). */
function MissedNote({ missed }: { missed: Pocket[] }) {
  if (!missed.length) return null;
  return <div className="daily-week-missed">
    <p>A missed card isn't gone. Every card comes round again in the {rotationDays().toLocaleString()}-day rotation, so it is years away, not lost:</p>
    <ul>{missed.map((pocket) => <li key={pocket.day}><b>{pocket.card}</b> comes back in {yearsAway(pocket.day, nextTurn(pocket.day))}.</li>)}</ul>
  </div>;
}

export function DailyWeekPage({ today }: { today: number }) {
  useCareer();
  const page = readWeekPage(browserRewardCareer().wasPaid, today);
  const reward = grantWords(weekPageReward());
  const missed = page.pockets.filter((pocket) => pocket.state === "missed");
  return <section className="daily-panel daily-week" aria-labelledby="daily-week-title">
    <span className="eyebrow">This week's page</span>
    <h2 id="daily-week-title" className="daily-week-title">{page.filed} of {page.pockets.length} cards filed{page.certified && <span className="daily-week-stamp">Certified</span>}</h2>
    <p className="daily-week-goal">{page.certified
      ? `${reward[0].toUpperCase()}${reward.slice(1)} is filed to your career.`
      : `File ${page.certifyAt} of the week's ${page.pockets.length} Daily Bout cards and the page is certified: ${reward}. A missed day doesn't break it.`}</p>
    <ol className="daily-week-pockets" aria-label="Monday to Sunday">{page.pockets.map((pocket) => <PocketSlip key={pocket.day} pocket={pocket} />)}</ol>
    <MissedNote missed={missed} />
  </section>;
}
