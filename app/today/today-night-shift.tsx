// The Night Shift on Today (framework §6.5, SM2-157; moved from Story Mode's home by docs/cleanup/plan.md §2.6): the
// weekend Contract of the Day. Tonight's board is one chapter and seed a day, the same for everyone; the nights worked so
// far never reset (there is no streak to lose) and the record lists every night filed, where the recent weekend nights
// can still be worked. Which chapter a night deals is the engine's (engine/story/night-shift.mjs); the history stays in
// the Saga record where it always was (`saga.nights`), so nothing is copied or migrated. Loaded on weekends only.
import { useState } from "react";
import { nightShiftFor, nightsOf } from "../../engine/story/night-shift.mjs";
import { sagaNames } from "../story/story-assets";
import { loadSagaChapters, sagaEnv } from "../story/story-package";
import { commitSaga, readSaga, startNight, unfinishedNights } from "../story/story-store";
import { navigate, serializeRoute } from "../shell/routing";
import { softFailure } from "../platform/soft-failure.ts";
import { localDay } from "./local-day.ts";
import { recentNightShiftDays } from "./today-day.ts";

type Night = { day: string; chapterId: string; won: boolean; rolls: number; level: number };
type Pkg = ReturnType<typeof sagaEnv>["pkg"];

const result = (entry: Night) => `${entry.won ? "Won" : "Lost"} in ${entry.rolls} rolls, level ${entry.level}`;

function nightName(pkg: Pkg, night: { arcId: string; chapterId: string }) {
  const arc = pkg.arcs.get(night.arcId);
  return `Ch ${(arc?.chapters ?? []).indexOf(night.chapterId) + 1} · ${pkg.chapters.get(night.chapterId)?.title ?? night.chapterId}, as ${sagaNames.fighter(arc?.protagonistId ?? "")}`;
}

/** Works a night: its chapter is loaded, the arc run is parked beside it (startNight), and the board opens. */
async function workNight(day: string) {
  const saved = unfinishedNights(readSaga())[day];
  const env = await loadSagaChapters([saved?.chapterId ?? nightShiftFor(sagaEnv().pkg as never, day)?.chapterId]);
  commitSaga((stored) => startNight(env, stored, day));
  navigate({ page: "campaigns", story: { view: "board" } });
}

export default function NightShift({ now = new Date() }: { now?: Date }) {
  const [busy, setBusy] = useState(false);
  const pkg = sagaEnv().pkg;
  const saga = readSaga();
  const unfinished = unfinishedNights(saga);
  const nights = nightsOf(saga) as { worked: number; archive: Night[] };
  const filed = new Map<string, Night>(nights.archive.map((entry) => [entry.day, entry]));
  const today = localDay(now);
  const recent = [...new Set([...recentNightShiftDays(now), ...Object.keys(unfinished).filter((day) => !filed.has(day))])].sort().reverse().filter((day) => day !== today);
  const tonight = unfinished[today] ?? nightShiftFor(pkg as never, today);
  if (!tonight) return null;
  const work = (day: string) => { setBusy(true); workNight(day).catch((error) => { setBusy(false); softFailure("night-shift-start", error); }); };
  const button = (day: string, label: string, primary: boolean) => <button type="button" className={`button ${primary ? "primary" : "ghost"}`} disabled={busy} onClick={() => work(day)}>{unfinished[day] ? "Continue this night" : label} <span aria-hidden="true">→</span></button>;
  const past = recent.filter((day) => !filed.has(day));
  const worked = nights.archive.filter((entry) => entry.day !== today).reverse();
  return <section className="today-contract today-night" aria-labelledby="today-night-title">
    <span className="eyebrow">The Night Shift · weekend contract</span>
    <h2 id="today-night-title">{nightName(pkg, tonight)}</h2>
    {filed.has(today) ? <p className="today-filed"><b>Filed tonight</b> {result(filed.get(today)!)}</p> : button(today, "Work tonight's shift", true)}
    <p className="today-note">Your regular Story chapter stays saved. Eligible bouts can earn Merit. Finishing the shift adds a record here.</p>
    <details className="reference-disclosure today-record">
      <summary>Your record · {nights.worked} night{nights.worked === 1 ? "" : "s"} worked</summary>
      {past.length > 0 && <><h3>Past shifts you can play</h3><p className="today-note">Recent weekend shifts and any unfinished shift stay available here.</p>
        <ol className="today-night-list">{past.map((day) => {
          const night = unfinished[day] ?? nightShiftFor(pkg as never, day)!;
          return <li key={day}><span><b>{day}</b> {nightName(pkg, night)}</span>{button(day, "Work this night", false)}</li>;
        })}</ol></>}
      {worked.length > 0 && <><h3>Filed to Night Shift record</h3><ol className="today-night-list">
        {worked.map((entry) => <li key={entry.day}><span><b>{entry.day}</b> {pkg.chapters.get(entry.chapterId)?.title ?? entry.chapterId}</span><small>{result(entry)}</small></li>)}
      </ol><p className="today-note">Story chapter progress lives in the <a href={serializeRoute({ page: "campaigns", story: { view: "ledger" } })}>Arc Ledger</a>.</p></>}
    </details>
  </section>;
}
