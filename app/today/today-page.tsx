// Today (#today; docs/cleanup/plan.md §2.6-§2.7, overlap M4): about ten minutes of daily work in one place. The Memo of
// the Day on top (engine/run/memo.mjs), then three tabs: the Contract of the Day (the Daily Bout and its card challenge on
// weekdays, keeping `paper-fu-daily-v1` and its streak; the Night Shift on weekends, with the bout below it), today's contracts (the Job Board) and the week's
// Quarterly Review. Rows other pages register in app/today/today-rows.ts follow the tabs. Every record is read where it
// already lives; nothing here files a result or decides a rule. Each tab keeps its record behind a "Your record"
// disclosure (LP-8), so the page stays inside the phone budget.
import { Suspense, useCallback, useState } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { memoOfTheDay } from "../../engine/run/memo.mjs";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { navigate, serializeRoute, type ScheduleActivity } from "../shell/routing";
import { useModeAccess } from "../play/mode-gate";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import { currentWorldFlags } from "../story/world-state.ts";
import { dailyNumber, streaks } from "./daily-bout.ts";
import { AssistedStamp, AttendanceRecord, Strip, untilNextBout } from "./daily-bout-ui";
import { useDailyRecord } from "./daily-store.ts";
import { dailyBoutAction, fighterById, fighterName, launchDailyBout, todaysBout } from "./daily-launch.ts";
import { BOARD, boardFor, completedOn, tierOf } from "./job-board";
import { attemptsLeft, readReview } from "./quarterly-review";
import { localDay, localDayNumber } from "./local-day.ts";
import { useDailyClock } from "./use-daily-clock";
import { feeLabel } from "./job-pay";
import { contractOfTheDay } from "./today-day.ts";
import { todayRows } from "./today-rows.ts";
import { useOpenTasks } from "./use-open-tasks";
import { placeById } from "../shell/site-navigation";
import { activitySchedule } from "./activity-schedule";
import { TodayActivity, TodaySchedule } from "./today-schedule";
import { isQuotaContract, QUOTA_LABEL } from "./quota-contract.ts";
import { ChallengeBrief, ChallengeCardFace } from "./daily-challenge-ui";
import "./daily-bout.css";
import "./today-page.css";

const NightShift = lazyWithRetry(() => import("./today-night-shift"));
const MemoBuilder = lazyWithRetry(() => import("../play/office-memos/memo-builder"));
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });

type TabId = "contract" | "contracts" | "weekly";

function Face({ catalogId }: { catalogId: string }) {
  const card = fighterById.get(catalogId);
  const art = card && (fighterIllustrationUrl(card) ?? artistUrl(card));
  return <span className="today-face" aria-hidden="true">{art && <img src={art} alt="" loading="lazy" decoding="async" {...facingProps(art)} />}</span>;
}

/** The Memo of the Day, and the door to Office Memos (app/play/office-memos) when Quick Duel or the Friends desk is open. */
function MemoOfTheDay({ now, tables }: { now: Date; tables: { quickDuel: boolean; friends: boolean } }) {
  const memo = memoOfTheDay(now);
  const [writing, setWriting] = useState(false);
  const destinations = [tables.quickDuel && "Quick Duel", tables.friends && "Friends"].filter(Boolean).join(" and ");
  if (!memo.id) return null;
  return <aside className="today-memo" aria-labelledby="today-memo-title">
    <span className="eyebrow" id="today-memo-title">Rule of the day</span>
    <p>{sentence(memo.line.replace(/^Today: [^-]+ - /, ""))}</p>
    <small>{memo.title} · Corporate Ladder</small>
    {destinations && <div className="today-memo-actions">
      <button type="button" className="button ghost" aria-haspopup="dialog" aria-describedby="memo-destinations" onClick={() => setWriting(true)}>Create a custom match rule</button>
      <small id="memo-destinations">For {destinations}</small>
    </div>}
    {writing && <Suspense fallback={<p role="status">Opening custom rules…</p>}><MemoBuilder open={writing} onClose={() => setWriting(false)} tables={tables} /></Suspense>}
  </aside>;
}

/**
 * The Daily Bout as the Contract of the Day: the day's card and its challenge (app/today/daily-challenge.ts). `streakOnly`
 * on weekends, when the Night Shift leads and the bout keeps the streak: the challenge stays, the card face and the
 * record fold away.
 */
function DailyContract({ now, streakOnly = false }: { now: number; streakOnly?: boolean }) {
  const today = localDayNumber(now);
  const bout = todaysBout(today);
  const record = useDailyRecord();
  const result = record.results[today];
  const streak = streaks(record, today);
  const status = result ? `${result.won ? "Won" : "Lost"} in ${result.rounds} ${result.rounds === 1 ? "round" : "rounds"}` : "Not filed yet";
  return <section className={`today-contract${streakOnly ? " is-streak" : ""}`} aria-labelledby="today-daily-title">
    <span className="eyebrow">{streakOnly ? "Keep your streak" : "Contract of the Day"} · Daily #{dailyNumber(today)}</span>
    <h2 id="today-daily-title" className="today-bout">
      <Face catalogId={bout.fighterId} /><span>{fighterName(bout.fighterId)} <small>vs</small> {fighterName(bout.opponentId)}</span><Face catalogId={bout.opponentId} />
    </h2>
    <div className={`today-challenge${streakOnly ? " is-compact" : ""}`}>
      {!streakOnly && <div className="today-challenge-card"><ChallengeCardFace catalogId={bout.card.catalogId} /></div>}
      <ChallengeBrief challenge={bout} />
    </div>
    <p className="today-status"><b>{status}</b> <AssistedStamp result={result} />{streak.played > 0 && <span> · {streak.played}-day streak</span>}</p>
    {result && !streakOnly && <Strip marks={result.strip} />}
    <div className="today-actions">
      <button type="button" className={`button ${result ? "ghost" : "primary"}`} onClick={() => launchDailyBout(bout, Boolean(result), "#today")}>{dailyBoutAction(bout, Boolean(result))} <span aria-hidden="true">→</span></button>
      <a className="button ghost" href={serializeRoute({ page: "daily" })}>Daily Bout desk</a>
      {!streakOnly && <small>Resets at local midnight · {untilNextBout(now)} left</small>}
    </div>
    {!streakOnly && <details className="reference-disclosure today-record">
      <summary>Your record · {streak.played}-day streak</summary>
      <AttendanceRecord record={record} today={today} />
      <p className="today-note">The first bout you finish each day is your official result. Everyone plays the same card, challenge and shuffle. Retry for the card the same day; your streak keeps the first result.</p>
    </details>}
  </section>;
}

function ContractOfTheDay({ now, nightShift }: { now: number; nightShift: boolean }) {
  if (contractOfTheDay(new Date(now), nightShift) === "daily-bout") return <>
    <DailyContract now={now} />
    {nightShift && <p className="today-note"><a href={serializeRoute({ page: "campaigns", story: { view: "night-shift" } })}>Night Shift schedule and saved runs</a></p>}
  </>;
  return <>
    <Suspense fallback={<p className="today-note" role="status">Opening the Night Shift…</p>}><NightShift now={new Date(now)} /></Suspense>
    <DailyContract now={now} streakOnly />
  </>;
}

function Contracts({ day }: { day: string }) {
  const board = boardFor(day, currentWorldFlags());
  const done = completedOn(day);
  return <section className="today-contract" aria-labelledby="today-jobs-title">
    <span className="eyebrow">{BOARD.title} · new contracts at local midnight</span>
    <h2 id="today-jobs-title">{board.length - board.filter((contract) => done.has(contract.id)).length} of {board.length} contracts open</h2>
    <ul className="today-jobs">{board.map((contract) => <li key={contract.id} className={done.has(contract.id) ? "is-done" : ""}>
      <Face catalogId={contract.client} />
      <span><b>{contract.title}</b><small>{tierOf(contract).label} · {feeLabel(contract.tier)}{isQuotaContract(contract) ? ` · ${QUOTA_LABEL}` : ""} · beat {fighterName(contract.opponent)}</small></span>
      {done.has(contract.id) && <span className="today-paid">Paid</span>}
    </li>)}</ul>
    <div className="today-actions"><a className="button primary" href={serializeRoute({ page: "jobs" })}>Open the Job Board <span aria-hidden="true">→</span></a></div>
  </section>;
}

export default function TodayPage({ schedule }: { schedule?: ScheduleActivity | true } = {}) {
  const now = useDailyClock();
  const date = new Date(now);
  const day = localDay(date);
  const access = useModeAccess();
  const open = (page: string) => access.forPage(page)?.open !== false;
  const today = localDayNumber(now);
  const daily = useDailyRecord();
  const board = boardFor(day, currentWorldFlags());
  const done = completedOn(day);
  const jobsOpen = board.filter((contract) => !done.has(contract.id)).length;
  const review = readReview();
  const left = attemptsLeft(review);
  const rows = todayRows(date, open);
  const reachable = useCallback((placeId: string) => { const page = placeById(placeId)?.page; return Boolean(page) && access.forPage(page!)?.open !== false; }, [access]);
  const work = useOpenTasks(reachable);
  // The Night Shift is the weekend's Contract of the Day: its dot sits on that tab with the Daily Bout's.
  const tasksOf = (place: string) => work.tasks.filter((task) => task.place === place);

  const tabs: (PageTab<TabId> & { open: boolean; finished: boolean })[] = [
    { id: "contract" as const, label: "Daily", hint: daily.results[today] ? "Filed" : "Open", open: open("daily"), finished: Boolean(daily.results[today]), tasks: [...tasksOf("daily"), ...tasksOf("today")] },
    { id: "contracts" as const, label: "Jobs", hint: jobsOpen ? `${jobsOpen} of ${board.length} open` : "All done", open: open("jobs"), finished: !jobsOpen, tasks: tasksOf("jobs") },
    { id: "weekly" as const, label: "Schedule", hint: "Daily to seasonal", open: true, finished: !left && !review.active, tasks: tasksOf("review") },
  ].filter((tab) => tab.open);
  const defaultTab = tabs.find((entry) => !entry.finished) ?? tabs[0];
  const [chosen, setChosen] = usePageTab<TabId>(defaultTab ? [defaultTab, ...tabs.filter((entry) => entry !== defaultTab)] : [{ id: "contract", label: "Daily" }], "today-tab");
  const tab = schedule ? "weekly" : tabs.find((entry) => entry.id === chosen)?.id ?? defaultTab?.id;
  const remaining = tabs.flatMap((entry) => entry.tasks ?? []).length + rows.filter(({ status }) => !status.done).length;
  const taskSummary: Record<string, string> = {
    "daily-bout": "Daily Bout · Unfiled",
    "job-board": `Jobs · ${jobsOpen} open`,
    "quarterly-review": review.active ? "Review · Resume" : `Review · ${left} left`,
    "night-shift": "Night Shift · Unfiled",
  };
  const nextTasks = tabs.flatMap((entry) => (entry.tasks ?? []).map((task) => ({ ...task, tab: entry.id }))).slice(0, 3);

  if (typeof schedule === "string") return <TodayActivity activity={schedule} now={now} />;
  const switchTab = (next: TabId) => {
    setChosen(next);
    if (next === "weekly") navigate({ page: "today", schedule: true });
    else if (schedule) navigate({ page: "today" });
  };

  return <main className="page-shell shell today-page" aria-labelledby="today-title">
    <header className="today-head">
      <span className="eyebrow">{LONG_DAY.format(date)}</span>
      <h1 id="today-title">Today.</h1>
      {work.ready && <p>{remaining ? `${remaining} thing${remaining === 1 ? "" : "s"} still open today.` : "All caught up for today."}</p>}
      {nextTasks.length > 0 && <ul className="today-next-tasks" aria-label="Work still open">{nextTasks.map((task) => <li key={task.id}>
        <button type="button" aria-label={task.label} onClick={() => { switchTab(task.tab); document.getElementById(`today-tab-${task.tab}`)?.focus(); }}>{taskSummary[task.id] ?? task.label}</button>
      </li>)}</ul>}
      <a className="today-rewards-link" href={serializeRoute({ page: "today", schedule: "rewards" })}>Reward history <span aria-hidden="true">→</span></a>
    </header>
    <MemoOfTheDay now={date} tables={{ quickDuel: open("playtest"), friends: open("duel") }} />
    {tab && <PageTabs id="today" label="Today's work" className="today-tabs" tabs={tabs} value={tab} onChange={switchTab}>
      {tab === "contract" && <ContractOfTheDay now={now} nightShift={open("campaigns")} />}
      {tab === "contracts" && <Contracts day={day} />}
      {tab === "weekly" && <TodaySchedule activities={activitySchedule(now, daily, open)} />}
    </PageTabs>}
    {rows.length > 0 && <ul className="today-rows" aria-label="Also today">{rows.map(({ row, status }) => <li key={row.id} className={status.done ? "is-done" : ""}>
      <a href={serializeRoute(row.route)}><span className="today-tick" aria-hidden="true">{status.done ? "✓" : ""}</span><span><b>{status.label}</b><small>{status.note}</small></span><i aria-hidden="true">→</i></a>
    </li>)}</ul>}
  </main>;
}
