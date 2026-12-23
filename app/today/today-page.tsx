// Today (#today; docs/cleanup/plan.md §2.6-§2.7, overlap M4): about ten minutes of daily work in one place. One line of
// how much is still open, then three tabs (the fight leads, design study W2-05): the Contract of the Day (the Daily Bout and its card challenge on
// weekdays, keeping `paper-fu-daily-v1` and its streak; the Night Shift on weekends, with the bout below it), today's contracts (the Job Board) and the week's
// Quarterly Review; the Memo of the Day (engine/run/memo.mjs) sits under them as the rule of the day. Rows other pages
// register in app/today/today-rows.ts follow. Every record is read where it
// already lives; nothing here files a result or decides a rule. Each tab keeps its record behind a "Your record"
// disclosure (LP-8), so the page stays inside the phone budget.
import { Suspense, useCallback, type ReactNode, type SyntheticEvent } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { memoOfTheDay } from "../../engine/run/memo.mjs";
import { memoTwist } from "./memo-line.ts";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { navigate, serializeRoute, type ScheduleActivity } from "../shell/routing";
import { useModeAccess } from "../play/mode-gate";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import { currentWorldFlags } from "../story/world-state.ts";
import { dailyNumber, streaks } from "./daily-bout.ts";
import { AssistedStamp, AttendanceRecord, StreakChip, streakHeading, streakWords, Strip, untilNextBout } from "./daily-bout-ui";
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
import { PfScreen, usePfScreen } from "../ui/pf-screen";

const NightShift = lazyWithRetry(() => import("./today-night-shift"));
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });

type TabId = "contract" | "contracts" | "weekly";

function Face({ catalogId }: { catalogId: string }) {
  const card = fighterById.get(catalogId);
  const art = card && (fighterIllustrationUrl(card) ?? artistUrl(card));
  return <span className="today-face" aria-hidden="true">{art && <img src={art} alt="" loading="lazy" decoding="async" {...facingProps(art)} />}</span>;
}

/** Reward history as a 44px icon chip on a phone screen's one-line head (a ledger page with a tick). */
function RewardsIcon() {
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M6 3h9l3 3v15H6z M9 9h6 M9 13h6 M9 17h3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
}

/** An opened fold at the end of a screen's body is brought into view there (it opens below the body's edge). */
function showOpenedFold(event: SyntheticEvent<HTMLDetailsElement>) {
  const fold = event.currentTarget;
  if (!fold.open) return;
  const still = document.documentElement.matches('[data-motion="reduced"]') || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => fold.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" }));
}

/**
 * The Memo of the Day: today's one twist on every Corporate Ladder run. It pays nothing extra. It sits under the day's
 * fight (W2-05), with a plain link to write your own house rules (Office Memos) on the Friends desk, where they play
 * (docs/design/plain-english-features.md).
 */

function MemoOfTheDay({ now, builder }: { now: Date; builder: boolean }) {
  const memo = memoOfTheDay(now);
  if (!memo.id) return null;
  return <aside className="today-memo" aria-labelledby="today-memo-title">
    <span className="eyebrow" id="today-memo-title">Rule of the day</span>
    <p>{sentence(memoTwist(memo.line))}</p>
    <small>{memo.title} · every Ladder run today</small>
    {builder && <a className="today-memo-builder" href={serializeRoute({ page: "duel" })}>Write your own house rules <span aria-hidden="true">→</span></a>}
  </aside>;
}

/**
 * The Daily Bout as the Contract of the Day: the day's card and its challenge (app/today/daily-challenge.ts). `streakOnly`
 * on weekends, when the Night Shift leads and the bout keeps the streak: the challenge stays, the card face and the
 * record fold away.
 */
function DailyContract({ now, streakOnly = false, screen = false, extras }: { now: number; streakOnly?: boolean; screen?: boolean; extras?: ReactNode }) {
  const today = localDayNumber(now);
  const bout = todaysBout(today);
  const record = useDailyRecord();
  const result = record.results[today];
  const streak = streaks(record, today);
  const status = result ? `${result.won ? "Won" : "Lost"} in ${result.rounds} ${result.rounds === 1 ? "round" : "rounds"}` : "Not filed yet";
  const { stake, chip } = streakWords(streak, Boolean(result));
  // The one fight button: pinned above the thumb bar on phones on weekdays (design study P1-04), inline in the weekend's short row.
  const fight = <button type="button" className={`button ${result ? "ghost" : "primary"}`} onClick={() => launchDailyBout(bout, Boolean(result), "#today")}>{dailyBoutAction(bout, Boolean(result))} <span aria-hidden="true">→</span></button>;
  const head = <>
    <span className="eyebrow">{streakOnly ? "Keep your streak" : "Contract of the Day"} · Daily #{dailyNumber(today)}</span>
    <h2 id="today-daily-title" className="today-bout">
      <Face catalogId={bout.fighterId} /><span>{fighterName(bout.fighterId)} <small>vs</small> {fighterName(bout.opponentId)}</span><Face catalogId={bout.opponentId} />
    </h2>
  </>;
  const body = <>
    <div className={`today-challenge${streakOnly ? " is-compact" : ""}`}>
      {!streakOnly && <div className="today-challenge-card"><ChallengeCardFace catalogId={bout.card.catalogId} /></div>}
      <ChallengeBrief challenge={bout} />
    </div>
    <p className="today-status"><b>{status}</b> <AssistedStamp result={result} />{streak.played > 0 && <span> · {streak.played}-day streak</span>}</p>
    {result && !streakOnly && <Strip marks={result.strip} />}
  </>;
  // On a phone screen Fight is the action row, in the layout (mobile app-feel #1); elsewhere it pins as before.
  const fightRow = !streakOnly && <div className={`today-fight${screen ? "" : " pf-pinned-cta"}`}>{fight}{stake && <small className="daily-stake">{stake}</small>}</div>;
  const actions = <div className="today-actions">
    {streakOnly && fight}
    <a className="button ghost" href={serializeRoute({ page: "daily" })}>Daily Bout desk</a>
    {!streakOnly && <small>Resets at local midnight · {untilNextBout(now)} left <StreakChip text={chip} /></small>}
  </div>;
  const recordFold = !streakOnly && <details className="reference-disclosure today-record">
      <summary>Your record{streak.played ? ` · ${streakHeading(streak)}` : ""}</summary>
      <AttendanceRecord record={record} today={today} />
      <p className="today-note">The first bout you finish each day is your official result. Everyone plays the same card, challenge and shuffle. Retry for the card the same day; your streak keeps the first result.</p>
    </details>;
  return <section className={`today-contract${streakOnly ? " is-streak" : ""}${screen ? " is-screen" : ""}`} aria-labelledby="today-daily-title">
    {screen
      ? <PfScreen head={head} action={fightRow}>{body}{actions}{recordFold}{extras}</PfScreen>
      : <>{head}{body}{fightRow}{actions}{recordFold}</>}
  </section>;
}

function ContractOfTheDay({ now, nightShift, screen = false, extras }: { now: number; nightShift: boolean; screen?: boolean; extras?: ReactNode }) {
  if (contractOfTheDay(new Date(now), nightShift) === "daily-bout") {
    const note = nightShift && <p className="today-note"><a href={serializeRoute({ page: "campaigns", story: { view: "night-shift" } })}>Night Shift schedule and saved runs</a></p>;
    // On a phone screen the note, the day's house rule and the rest of today scroll in the contract's body.
    return screen ? <DailyContract now={now} screen extras={<>{note}{extras}</>} /> : <><DailyContract now={now} />{note}</>;
  }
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
  const phoneScreen = usePfScreen();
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

  if (typeof schedule === "string") return <TodayActivity activity={schedule} now={now} />;
  const switchTab = (next: TabId) => {
    setChosen(next);
    if (next === "weekly") navigate({ page: "today", schedule: true });
    else if (schedule) navigate({ page: "today" });
  };

  // On a phone held upright the Daily Bout is a screen (mobile app-feel #1): the head is one line, the date and a
  // Reward history chip, with the tabs under it; the day's house rule and the rest of today scroll in its body.
  const openSentence = remaining ? `${remaining} thing${remaining === 1 ? "" : "s"} still open today.` : "All caught up for today.";
  const contractScreen = phoneScreen && tab === "contract" && contractOfTheDay(date, open("campaigns")) === "daily-bout";
  // The Jobs and Schedule tabs are screens on a phone too (APP-FEEL): the tab and the day's extras scroll in the body.
  const tabScreen = phoneScreen && (tab === "contracts" || tab === "weekly");
  const screen = contractScreen || tabScreen;
  const memo = <MemoOfTheDay now={date} builder={open("duel")} />;
  const alsoToday = rows.length > 0 && <ul className="today-rows" aria-label="Also today">{rows.map(({ row, status }) => <li key={row.id} className={status.done ? "is-done" : ""}>
      <a href={serializeRoute(row.route)}><span className="today-tick" aria-hidden="true">{status.done ? "✓" : ""}</span><span><b>{status.label}</b><small>{status.note}</small></span><i aria-hidden="true">→</i></a>
    </li>)}</ul>;
  return <main className={`page-shell shell today-page${screen ? " is-screen" : ""}`} aria-labelledby="today-title">
    <header className="today-head">
      {/* On a phone screen's one-line head: a short date (never wraps) and a short count (may shrink); the full
          words stay for screen readers. */}
      {screen
        ? <span className="eyebrow"><span aria-hidden="true">{SHORT_DAY.format(date)}</span><span className="sr-only">{LONG_DAY.format(date)}</span></span>
        : <span className="eyebrow">{LONG_DAY.format(date)}</span>}
      <h1 id="today-title">Today.</h1>
      {work.ready && (screen
        ? <p><span aria-hidden="true">{remaining ? `${remaining} open` : "All done"}</span><span className="sr-only">{openSentence}</span></p>
        : <p>{openSentence}</p>)}
      {screen
        ? <a className="today-rewards-chip" href={serializeRoute({ page: "today", schedule: "rewards" })} aria-label="Reward history"><RewardsIcon /></a>
        : <a className="today-rewards-link" href={serializeRoute({ page: "today", schedule: "rewards" })}>Reward history <span aria-hidden="true">→</span></a>}
    </header>
    {tab && <PageTabs id="today" label="Today's work" className="today-tabs" tabs={tabs} value={tab} onChange={switchTab}>
      {tab === "contract" && <ContractOfTheDay now={now} nightShift={open("campaigns")} screen={contractScreen} extras={<>
        {memoOfTheDay(date).id && <details className="reference-disclosure today-memo-fold" onToggle={showOpenedFold}><summary>House rules today</summary>{memo}</details>}
        {alsoToday}
      </>} />}
      {tab === "contracts" && (tabScreen ? <PfScreen className="today-tab-screen"><Contracts day={day} />{memo}{alsoToday}</PfScreen> : <Contracts day={day} />)}
      {tab === "weekly" && (tabScreen ? <PfScreen className="today-tab-screen"><TodaySchedule activities={activitySchedule(now, daily, open)} />{memo}{alsoToday}</PfScreen> : <TodaySchedule activities={activitySchedule(now, daily, open)} />)}
    </PageTabs>}
    {!screen && memo}
    {!screen && alsoToday}
  </main>;
}
