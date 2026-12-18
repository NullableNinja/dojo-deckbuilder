// Department Rivalry's notice on the Bulletin's cork (app/home/bulletin-board.tsx): the season meter, your side against
// the rival department's seeded pace, its staff's latest filings and the stamps you have won. Light: no engine.
import { useEffect, useRef, useState } from "react";
import { dayLabel, utcDay } from "../today/daily-bout.ts";
import { AUTO_WEIGHT, DAILY_CAP, rivalPosts, rivalSeason, rivalSide, rivalTotal, SEASON_DAYS, seasonDayIndex, seasonOfDay, seasonStartDay, yourTotal, type RivalryStamp } from "./rivalry.ts";
import { chooseSide, readRivalry } from "./rivalry-store.ts";
import "./rivalry.css";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const closingDay = (season: number) => dayLabel(seasonStartDay(season) + SEASON_DAYS - 1);

function StampArchive({ stamps }: { stamps: RivalryStamp[] }) {
  if (!stamps.length) return null;
  return <details className="rivalry-archive"><summary>Season stamps ({stamps.length})</summary>
    <ol>{[...stamps].reverse().map((stamp) => <li key={stamp.season}>
      <b>{stamp.side}</b><span>Won · ended {closingDay(stamp.season)} UTC</span>
      {Number.isInteger(stamp.score) && Number.isInteger(stamp.rivalScore) && <span>{stamp.score}–{stamp.rivalScore} K.O.s</span>}
    </li>)}</ol>
  </details>;
}

const dayMs = 86_400_000;

export function RivalryNotice({ day: fixedDay }: { day?: number }) {
  const [now, setNow] = useState(Date.now);
  const day = fixedDay ?? utcDay(now);
  const [record, setRecord] = useState(() => readRivalry(day));
  const [choice, setChoice] = useState<{ season: number; side: string } | null>(null);
  const choiceButton = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const season = seasonOfDay(day);
  const pending = choice?.season === season ? choice.side : null;
  const entry = record.season === season ? record : readRivalry(day);
  const rival = rivalSeason(season);
  const at = seasonDayIndex(season, day);
  const closes = closingDay(season);
  const minutes = Math.ceil(((utcDay(now) + 1) * dayMs - now) / 60_000);
  const remaining = `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(clock);
  }, []);
  if (!entry.side) {
    return <article className="bulletin-notice bulletin-notice--season" aria-labelledby="rivalry-title">
      <i className="bulletin-pin" aria-hidden="true" />
      <span className="bulletin-kicker">Join · Department Rivalry</span>
      <h3 id="rivalry-title">{rival.sides[0]} vs {rival.sides[1]}</h3>
      <p>Your choice is locked for this two-week season. The last day is {closes} (UTC). Up to {DAILY_CAP} credited K.O.s count each UTC day{AUTO_WEIGHT < 1 && `; a match Auto played counts ${AUTO_WEIGHT === 0.5 ? "half" : `×${AUTO_WEIGHT}`}`}. The winning side earns an ID-card stamp.</p>
      <form className="rivalry-join" onSubmit={(event) => {
        event.preventDefault();
        if (!pending) return;
        setRecord(chooseSide(pending, day));
        setChoice(null);
        requestAnimationFrame(() => title.current?.focus());
      }}>
        <div className="rivalry-sides" role="group" aria-label="Pick your department">
          {rival.sides.map((side) => <button key={side} type="button" className="button ghost" aria-pressed={side === pending} onClick={(event) => { choiceButton.current = event.currentTarget; setChoice({ season, side }); }}>Choose {side}</button>)}
        </div>
        {pending && <div className="rivalry-confirm"><button type="submit" className="button primary">Join {pending}</button>
          <button type="button" className="button ghost" onClick={() => { setChoice(null); choiceButton.current?.focus(); }}>Cancel</button></div>}
      </form>
      <StampArchive stamps={entry.stamps} />
    </article>;
  }
  const mine = yourTotal(entry);
  const theirs = rivalTotal(rival, at);
  const them = rivalSide(rival, entry.side);
  const today = entry.kos[day] ?? 0;
  const scale = Math.max(mine, theirs, 1);
  const lead = mine === theirs ? "Dead level." : mine > theirs ? `${entry.side} leads by ${mine - theirs}.` : `${them} leads by ${theirs - mine}.`;
  return <article className="bulletin-notice bulletin-notice--season" aria-labelledby="rivalry-title">
    <i className="bulletin-pin" aria-hidden="true" />
    <span className="bulletin-kicker">Department Rivalry · day {at + 1} of {SEASON_DAYS}</span>
    <h3 id="rivalry-title" ref={title} tabIndex={-1}>{entry.side} vs {them}</h3>
    <dl className="rivalry-meter">
      <div><dt>{entry.side} (you)</dt><dd><span className="rivalry-bar rivalry-bar--you" style={{ inlineSize: `calc(${mine / scale} * 70%)` }} aria-hidden="true" />{plural(mine, "K.O.")}</dd></div>
      <div><dt>{them} (simulated)</dt><dd><span className="rivalry-bar rivalry-bar--them" style={{ inlineSize: `calc(${theirs / scale} * 70%)` }} aria-hidden="true" />{plural(theirs, "K.O.")}</dd></div>
    </dl>
    <p>{lead} {today} of {DAILY_CAP} K.O.s this UTC day. Resets at 00:00 UTC in {remaining}. The last day is {closes} (UTC).</p>
    {today >= DAILY_CAP ? <p className="rivalry-full"><b>Daily contribution full</b></p>
      : <a className="button ghost" href="#play/quick-duel">Fight a Quick Duel</a>}
    <h4 className="rivalry-feed-title">Simulated rival desk</h4>
    <ul className="rivalry-feed" aria-label="Simulated rival desk">
      {rivalPosts(rival, at).map((post) => <li key={post.dayIndex}><b>{post.handle}</b> filed {plural(post.kos, "K.O.")} for {them}{post.dayIndex === at ? " this UTC day" : ""}.</li>)}
    </ul>
    <StampArchive stamps={entry.stamps} />
  </article>;
}
