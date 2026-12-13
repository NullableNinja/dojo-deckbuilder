// Department Rivalry's notice on the Bulletin's cork (app/home/bulletin-board.tsx): the season meter, your side against
// the rival department's seeded pace, its staff's latest filings and the stamps you have won. Light: no engine.
import { useState } from "react";
import { dayLabel, utcDay } from "../today/daily-bout.ts";
import { AUTO_WEIGHT, DAILY_CAP, rivalPosts, rivalSeason, rivalSide, rivalTotal, SEASON_DAYS, seasonDayIndex, seasonOfDay, seasonStartDay, yourTotal } from "./rivalry.ts";
import { chooseSide, readRivalry } from "./rivalry-store.ts";
import "./rivalry.css";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function RivalryNotice({ day = utcDay() }: { day?: number }) {
  const [entry, setEntry] = useState(() => readRivalry(day));
  const season = seasonOfDay(day);
  const rival = rivalSeason(season);
  const at = seasonDayIndex(season, day);
  const closes = dayLabel(seasonStartDay(season) + SEASON_DAYS - 1);
  const lastStamp = entry.stamps.at(-1);
  if (!entry.side) {
    return <article className="bulletin-notice bulletin-notice--season" aria-labelledby="rivalry-title">
      <i className="bulletin-pin" aria-hidden="true" />
      <span className="bulletin-kicker">Department Rivalry · season meter</span>
      <h3 id="rivalry-title">{rival.sides[0]} vs {rival.sides[1]}</h3>
      <p>Pick a side for this two-week season. Every K.O. you file counts for it (up to {DAILY_CAP} a day; a match Auto played counts {AUTO_WEIGHT === 0.5 ? "half" : `×${AUTO_WEIGHT}`}). The side ahead on {closes} gets a stamp on its agents' ID cards.</p>
      <div className="rivalry-sides" role="group" aria-label="Pick your department">
        {rival.sides.map((side) => <button key={side} type="button" className="button ghost" onClick={() => setEntry(chooseSide(side, day))}>Join {side}</button>)}
      </div>
      {lastStamp && <p className="rivalry-stamp-line">Stamp on file: <b>{lastStamp.side}</b>.</p>}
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
    <h3 id="rivalry-title">{entry.side} vs {them}</h3>
    <dl className="rivalry-meter">
      <div><dt>{entry.side} (you)</dt><dd><span className="rivalry-bar rivalry-bar--you" style={{ inlineSize: `calc(${mine / scale} * 70%)` }} aria-hidden="true" />{plural(mine, "K.O.")}</dd></div>
      <div><dt>{them}</dt><dd><span className="rivalry-bar rivalry-bar--them" style={{ inlineSize: `calc(${theirs / scale} * 70%)` }} aria-hidden="true" />{plural(theirs, "K.O.")}</dd></div>
    </dl>
    <p>{lead} Today you have filed {today} of {DAILY_CAP}. The season closes {closes}.</p>
    <ul className="rivalry-feed" aria-label={`${them}'s latest filings`}>
      {rivalPosts(rival, at).map((post) => <li key={post.dayIndex}><b>{post.handle}</b> filed {plural(post.kos, "K.O.")} for {them}{post.dayIndex === at ? " today" : ""}.</li>)}
    </ul>
    {lastStamp && <p className="rivalry-stamp-line"><span className="rivalry-stamp" aria-hidden="true">Won</span> Stamp on file: <b>{lastStamp.side}</b>{entry.stamps.length > 1 ? ` (${plural(entry.stamps.length, "season")} won)` : ""}.</p>}
  </article>;
}
