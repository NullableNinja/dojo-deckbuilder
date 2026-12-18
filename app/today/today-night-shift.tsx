// The Night Shift on Today (framework §6.5, SM2-157; moved from Story Mode's home by docs/cleanup/plan.md §2.6): the
// weekend Contract of the Day. Tonight's board is one chapter and seed a day, the same for everyone; the nights worked so
// far never reset (there is no streak to lose) and the record lists every night filed, where the recent weekend nights
// can still be worked. Which chapter a night deals is the engine's (engine/story/night-shift.mjs); the history stays in
// the Saga record where it always was (`saga.nights`), so nothing is copied or migrated. Loaded on weekends only.
import { useState } from "react";
import { nightShiftFor, nightsOf } from "../../engine/story/night-shift.mjs";
import { sagaNames } from "../story/story-assets";
import { loadSagaChapters, sagaEnv } from "../story/story-package";
import { commitSaga, readSaga, startNight, unfinishedNights, type Saga } from "../story/story-store";
import { navigate, serializeRoute } from "../shell/routing";
import { softFailure } from "../platform/soft-failure.ts";
import { useModeAccess } from "../play/mode-gate";
import type { RunEnv } from "../story/story-view.ts";
import { localDay } from "./local-day.ts";
import { useDailyClock } from "./use-daily-clock";
import { isNightShiftDay, nextNightShiftDate, recentNightShiftDays } from "./today-day.ts";
import "./night-shift-desk.css";

type Night = { day: string; chapterId: string; won: boolean; rolls: number; level: number };
type Pkg = ReturnType<typeof sagaEnv>["pkg"];

const result = (entry: Night) => `${entry.won ? "Won" : "Lost"} in ${entry.rolls} rolls, level ${entry.level}`;
const DAY_LABEL = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const deskLink = serializeRoute({ page: "campaigns", story: { view: "night-shift" } });

const dayLabel = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  const local = new Date(year, month - 1, date);
  return Number.isNaN(local.getTime()) ? day : DAY_LABEL.format(local);
};

const ShiftDate = ({ day }: { day: string }) => <b><time dateTime={day}>{dayLabel(day)}</time></b>;

function RelatedChapter({ pkg, chapterId }: { pkg: Pkg; chapterId: string }) {
  const chapter = pkg.chapters.get(chapterId);
  return chapter ? <a href={serializeRoute({ page: "campaigns", story: { view: "ledger", chapterId } })} aria-label={`View ${chapter.title} in the Arc Ledger`}>View chapter in Arc Ledger</a> : null;
}

function nightName(pkg: Pkg, night: { arcId: string; chapterId: string }) {
  const arc = pkg.arcs.get(night.arcId);
  const number = (arc?.chapters ?? []).indexOf(night.chapterId) + 1;
  const title = pkg.chapters.get(night.chapterId)?.title ?? night.chapterId;
  return arc && number > 0 ? `Ch ${number} · ${title}, as ${sagaNames.fighter(arc.protagonistId)}` : title;
}

type LoadChapters = (chapterIds: readonly (string | null | undefined)[]) => Promise<RunEnv>;

/** Works a night: its chapter is loaded, the arc run is parked beside it (startNight), and the board opens. */
async function workNight(day: string, loadChapters: LoadChapters) {
  const saved = unfinishedNights(readSaga())[day];
  const env = await loadChapters([saved?.chapterId ?? nightShiftFor(sagaEnv().pkg as never, day)?.chapterId]);
  const started = commitSaga((stored) => startNight(env, stored, day));
  if (!started || started.run?.night !== day) throw new Error("The shift could not be saved");
  return started;
}

type ShiftDesk = { loadChapters: LoadChapters; onStarted: (saga: Saga) => void };

export default function NightShift({ now = new Date(), desk, canStart = true }: { now?: Date; desk?: ShiftDesk; canStart?: boolean }) {
  const [busyDay, setBusyDay] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const pkg = sagaEnv().pkg;
  const saga = readSaga();
  const unfinished = unfinishedNights(saga);
  const nights = nightsOf(saga) as { worked: number; archive: Night[] };
  const filed = new Map<string, Night>(nights.archive.map((entry) => [entry.day, entry]));
  const today = localDay(now);
  const open = canStart && isNightShiftDay(now);
  const resumable = Object.keys(unfinished).filter((day) => !filed.has(day));
  const savedArchive = resumable.filter((day) => day !== today).sort().reverse();
  const recent = [...new Set([...recentNightShiftDays(now), ...resumable])].sort().reverse().filter((day) => day !== today);
  const tonight = unfinished[today] ?? nightShiftFor(pkg as never, today);
  const todaysFiling = filed.get(today);
  const work = (day: string) => {
    setBusyDay(day);
    setError(false);
    void workNight(day, desk?.loadChapters ?? loadSagaChapters).then((started) => {
      desk?.onStarted(started);
      navigate({ page: "campaigns", story: { view: "board" } });
    }).catch((failure) => { setBusyDay(null); setError(true); softFailure("night-shift-start", failure); });
  };
  const button = (day: string, label: string, primary: boolean) => <button type="button" className={`button ${primary ? "primary" : "ghost"}`} disabled={busyDay !== null}
    aria-label={`${unfinished[day] ? "Continue shift" : label} for ${dayLabel(day)}`} onClick={() => work(day)}>{busyDay === day ? "Opening shift…" : unfinished[day] ? "Continue this night" : label} <span aria-hidden="true">→</span></button>;
  const past = recent.filter((day) => !filed.has(day) && (!desk || !unfinished[day]));
  const worked = nights.archive.filter((entry) => entry.day !== today).reverse();
  return <section className="today-contract today-night" aria-labelledby="today-night-title">
    <span className="eyebrow">The Night Shift · weekend contract</span>
    <h2 id="today-night-title">{tonight && (isNightShiftDay(now) || unfinished[today]) ? nightName(pkg, tonight) : `Next shift ${DAY_LABEL.format(nextNightShiftDate(now))}`}</h2>
    {todaysFiling ? <p className="today-note"><b>Filed to Night Shift record.</b> {result(todaysFiling)} <RelatedChapter pkg={pkg} chapterId={todaysFiling.chapterId} /></p> : (open || unfinished[today]) && button(today, "Work tonight's shift", true)}
    {desk && savedArchive.length > 0 && <section className="night-shift-saved" aria-labelledby="night-shift-saved-title">
      <h3 id="night-shift-saved-title">Saved shifts</h3>
      <ul className="today-night-list">{savedArchive.map((day) => <li key={day}>
        <span><ShiftDate day={day} /> {nightName(pkg, unfinished[day])}</span>
        {button(day, "Work this night", false)}
      </li>)}</ul>
    </section>}
    <p className="today-note">Your regular Story chapter stays saved. Eligible bouts can earn Merit. Finishing the shift adds a record here.</p>
    {busyDay && <p className="today-note" role="status">Opening the {dayLabel(busyDay)} shift…</p>}
    {error && <p className="today-note" role="alert">The shift could not open. Your save is still here. Try again from this desk.</p>}
    {!desk && <p className="today-note"><a href={deskLink}>Night Shift schedule and saved runs</a></p>}
    <details className="reference-disclosure today-record">
      <summary>Your record · {nights.worked} night{nights.worked === 1 ? "" : "s"} worked</summary>
      {past.length > 0 && <><h3>Past shifts you can play</h3><p className="today-note">Recent shifts open again on weekends. Saved shifts can resume any day.</p>
        <ol className="today-night-list">{past.map((day) => {
          const night = unfinished[day] ?? nightShiftFor(pkg as never, day);
          return night && <li key={day}><span><ShiftDate day={day} /> {nightName(pkg, night)}</span>{(open || unfinished[day]) ? button(day, "Work this night", false) : <small>Open on weekends</small>}</li>;
        })}</ol></>}
      {worked.length > 0 && <><h3>Filed to Night Shift record</h3><ol className="today-night-list">
        {worked.map((entry) => <li key={entry.day}><span><ShiftDate day={entry.day} /> {pkg.chapters.get(entry.chapterId)?.title ?? entry.chapterId}</span><small>{result(entry)}</small><RelatedChapter pkg={pkg} chapterId={entry.chapterId} /></li>)}
      </ol><p className="today-note">Story chapter progress lives in the <a href={serializeRoute({ page: "campaigns", story: { view: "ledger" } })}>Arc Ledger</a>.</p></>}
    </details>
  </section>;
}

export function NightShiftDesk({ onChapters, onResumeChapter, loadChapters, onStarted }: ShiftDesk & {
  onChapters: () => void; onResumeChapter: (arcId: string, chapterId: string) => Promise<void>;
}) {
  const now = useDailyClock();
  const [chapterError, setChapterError] = useState(false);
  const access = useModeAccess().forPage("today");
  const saga = readSaga();
  const arcRun = saga.run?.night ? saga.parkedRun : saga.run;
  return <main className="night-shift-desk page-shell shell" aria-labelledby="night-shift-desk-title">
    <header><span className="eyebrow">Story Mode</span><h1 id="night-shift-desk-title">The Night Shift</h1>
      <p>New shifts open at local midnight on weekends. Resume a saved shift any day.</p>
      {access && !access.open && <p>Starting a shift opens at Clearance Level {access.level}.</p>}
    </header>
    {arcRun && !arcRun.night && <section className="night-shift-chapter" aria-labelledby="night-shift-chapter-title">
      <h2 id="night-shift-chapter-title">Regular chapter</h2>
      <button type="button" className="button ghost" onClick={() => { setChapterError(false); void onResumeChapter(arcRun.arcId, arcRun.chapterId).catch(() => setChapterError(true)); }}>
        Resume {sagaEnv().pkg.chapters.get(arcRun.chapterId)?.title ?? "saved chapter"}
      </button>
      {chapterError && <p role="alert">The chapter could not open. Try resuming it again.</p>}
    </section>}
    <NightShift now={new Date(now)} canStart={access?.open !== false} desk={{ loadChapters, onStarted }} />
    <button type="button" className="button ghost" onClick={onChapters}>Back to the chapters</button>
  </main>;
}
