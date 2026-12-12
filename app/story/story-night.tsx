// The Night Shift card on Story Mode's home (framework §6.5, SM2-157): tonight's board (one chapter and seed a day, the
// same for everyone), the nights worked so far (never reset; there is no streak to lose) and the archive, where any of
// the last week's nights can still be worked. Which chapter a night deals is the engine's (engine/story/night-shift.mjs).
import { nightShiftFor, nightsOf } from "../../engine/story/night-shift.mjs";
import { sagaNames } from "./story-assets";
import type { RunEnv } from "./story-view.ts";

/** A local date as "YYYY-MM-DD", `back` days before `from`. */
function dayBefore(from: Date, back = 0) {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() - back);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const ARCHIVE_DAYS = 7;
type Saga = { run?: { night?: string } | null; parkedRun?: { night?: string } | null; nights?: unknown };
type Night = { day: string; chapterId: string; won: boolean; rolls: number; level: number };

export function NightShift({ env, saga, now = new Date(), onWork }: { env: RunEnv; saga: Saga; now?: Date; onWork: (day: string) => void }) {
  const nights = nightsOf(saga) as { worked: number; archive: Night[] };
  const filed = new Map<string, Night>(nights.archive.map((entry) => [entry.day, entry]));
  const days = Array.from({ length: ARCHIVE_DAYS }, (_, back) => dayBefore(now, back));
  const tonight = nightShiftFor(env.pkg as never, days[0]);
  if (!tonight) return null;
  const nameOf = (night: { arcId: string; chapterId: string }) => {
    const arc = env.pkg.arcs.get(night.arcId);
    return `Ch ${(arc?.chapters ?? []).indexOf(night.chapterId) + 1} · ${env.pkg.chapters.get(night.chapterId)?.title ?? night.chapterId}, as ${sagaNames.fighter(arc?.protagonistId)}`;
  };
  const button = (day: string, label: string) => <button type="button" className={day === days[0] ? "saga-primary" : "saga-ghost"} onClick={() => onWork(day)}>{saga.run?.night === day || saga.parkedRun?.night === day ? "Continue this night" : label}</button>;
  const result = (entry: { won: boolean; rolls: number; level: number }) => `${entry.won ? "Won" : "Lost"} in ${entry.rolls} rolls, level ${entry.level}`;
  return <section className="saga-night" aria-labelledby="saga-night-title">
    <header>
      <span className="saga-eyebrow">The Night Shift · {nights.worked} night{nights.worked === 1 ? "" : "s"} worked</span>
      <h2 id="saga-night-title">Tonight: {nameOf(tonight)}</h2>
      <p className="saga-note">One board a night, the same for everyone. It pays nothing toward your arcs and costs nothing: your arc run waits where you left it.</p>
    </header>
    {filed.has(days[0]) ? <p className="saga-night-filed"><b>Filed tonight</b> {result(filed.get(days[0])!)}</p> : button(days[0], "Work tonight's shift")}
    <details className="saga-night-archive">
      <summary>The archive</summary>
      <ol>
        {days.slice(1).map((day) => {
          const night = nightShiftFor(env.pkg as never, day)!;
          const entry = filed.get(day);
          return <li key={day}><span><b>{day}</b> {nameOf(night)}</span>{entry ? <small>{result(entry)}</small> : button(day, "Work this night")}</li>;
        })}
        {nights.archive.filter((entry) => !days.includes(entry.day)).reverse().map((entry) =>
          <li key={entry.day}><span><b>{entry.day}</b> {env.pkg.chapters.get(entry.chapterId)?.title ?? entry.chapterId}</span><small>{result(entry)}</small></li>)}
      </ol>
    </details>
  </section>;
}
