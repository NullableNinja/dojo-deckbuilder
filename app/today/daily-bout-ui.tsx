// The Daily Bout page (#daily), the receipt on the mat's result, and the launch hand-off. Every number comes
// from app/today/daily-bout.ts and the engine's event log; nothing here decides a rule.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { dailyNumber, dailyResultOf, dayLabel, shareText, streakHeading, streaks, streakWords, type DailyMark, type DailyRecord, type DailyResult } from "./daily-bout.ts";
import { localDayNumber, untilLocalMidnight } from "./local-day.ts";
import { ChallengeBrief, ChallengeCardFace, ChallengeResult } from "./daily-challenge-ui";
import type { DailyChallengeFiling } from "./daily-reward.ts";
import { fileDailyResult, useDailyRecord } from "./daily-store.ts";
import { dailyLaunchRequest } from "./daily-launch-request.ts";
import { winPayLine } from "../result/win-pay.ts";
import { dailyBoutAction, fighterById as byId, fighterName, launchDailyBout, todaysBout } from "./daily-launch.ts";
import { useMatchEdition } from "../result/match-edition";
import { attemptsLeft, readReview, REVIEW, reviewFor, reviewScoreGoal } from "./quarterly-review";
import { navigate, serializeRoute } from "../shell/routing";
import { LockedEntry, useOpensAt } from "../play/mode-link";
import { faceOff } from "../mat/fighter-voices.ts";
import { playFoley } from "../ui/paper-foley";
import type { EngineGame, SessionSetup } from "../mat/engine-session.ts";
import "./daily-bout.css";
import { LeadOn } from "../result/result-primary";
import { softFailure } from "../platform/soft-failure.ts";
import { DIFFICULTIES } from "../play/play-setup-settings";
import { useDailyClock } from "./use-daily-clock";
import { isNightShiftDay } from "./today-day";
import { AutoPayLine } from "../career/auto-pay-line";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import "./daily-bout-phone.css";
import { dailyAutoNote } from "../career/auto-pay-words.ts";
import autoStylesJson from "../../content/auto-styles.json" with { type: "json" };
import { WARM_ON_INTENT } from "../mat/warm-mat";
import { LaunchNote, LaunchStatus, useLaunchPress } from "../ui/launch-press";

export { dailyResultOf, streakHeading, streakWords };

const MARK_LABEL: Record<DailyMark, string> = { hit: "You out-hit them", hurt: "They out-hit you", even: "Even round", ko: "Knockout", down: "You went down" };

export function Strip({ marks }: { marks: DailyMark[] }) {
  return <ol className="daily-strip" aria-label={`Round by round: ${marks.map((mark, index) => `round ${index + 1}, ${MARK_LABEL[mark]}`).join("; ")}`}>
    {marks.map((mark, index) => <li key={index} className={`is-${mark}`} title={`Round ${index + 1}: ${MARK_LABEL[mark]}`}><span aria-hidden="true">{mark === "ko" ? "★" : mark === "down" ? "✕" : ""}</span></li>)}
  </ol>;
}

function shareUrl() {
  return `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "daily" })}`;
}

/** Share with the system sheet when there is one, else copy to the clipboard. Returns what happened. */
type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";
async function shareResult(text: string): Promise<ShareOutcome> {
  if (typeof navigator.share === "function") {
    try { await navigator.share({ text }); return "shared"; }
    catch (error) { if (error instanceof Error && error.name === "AbortError") return "cancelled"; }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch (error) {
    softFailure("daily-share-copy", error);
    return "failed";
  }
}

/** The Assisted stamp beside a Daily Bout score Auto played part of (docs/auto-battle-plan.md §3.8): ink on paper. */
export function AssistedStamp({ result }: { result: Pick<DailyResult, "assisted"> | undefined }) {
  return result?.assisted ? <span className="daily-assisted" title="Auto played some of the turns">Assisted</span> : null;
}

function ShareButton({ result, quiet = false, label = "Share the receipt" }: { result: DailyResult; quiet?: boolean; label?: string }) {
  const [state, setState] = useState<"idle" | ShareOutcome>("idle");
  const text = () => shareText(result, { fighter: fighterName(result.fighterId), opponent: fighterName(result.opponentId) }, shareUrl());
  return <div className="daily-share">
    <button type="button" className={`button ${quiet ? "ghost" : "primary"}`} onClick={async () => { const outcome = await shareResult(text()); setState(outcome); if (outcome === "shared" || outcome === "copied") playFoley("stamp", 0.8); }}>{label}</button>
    <span role="status">{state === "copied" ? "Copied to your clipboard." : state === "shared" ? "Sent." : state === "cancelled" ? "Sharing was cancelled." : state === "failed" ? "Sharing is unavailable. You can copy the receipt below." : ""}</span>
    {state === "failed" && <textarea aria-label="Copyable Daily Bout receipt" rows={5} readOnly value={text()} />}
  </div>;
}

/** Whether a finished game was filed as its day's official result (kept per game, so a re-render never re-files it). */
const officialFilings = new WeakMap<EngineGame, boolean>();

/**
 * On the mat's result: shows the strip, the streak and the share button. `official`: whether the mat filed this result
 * as the day's official one when the match ended (app/result/match-filing.ts); without it, the receipt files the result once.
 */
export function DailyReceipt({ game, setup, assisted = false, official: filedOfficial, challenge }: { game: EngineGame; setup: SessionSetup; assisted?: boolean; official?: boolean; challenge?: DailyChallengeFiling | null }) {
  const result = useMemo(() => dailyResultOf(game, setup, 0, { assisted }), [game, setup, assisted]);
  const practice = setup.event?.practice === true;
  const [official, setOfficial] = useState(() => !practice && (filedOfficial ?? officialFilings.get(game) ?? false));
  useEffect(() => {
    if (!result || practice || filedOfficial !== undefined || officialFilings.has(game)) return;
    const filed = fileDailyResult(result);
    officialFilings.set(game, filed);
    setOfficial(filed);
  }, [game, result, practice, filedOfficial]);
  const record = useDailyRecord();
  if (!result) return null;
  const filed = record.results[result.day];
  const shown = official && filed ? filed : result;
  const streak = streaks(record, localDayNumber());
  return <section className="daily-receipt" aria-labelledby="daily-receipt-title">
    <header><span className="eyebrow">Daily Bout #{dailyNumber(result.day)} · {dayLabel(result.day)}</span><h3 id="daily-receipt-title">{official ? "Official result filed" : "Practice run"} <AssistedStamp result={shown} /></h3>
      <p>{official ? "The first finished bout of the day is the one that counts for the streak. Everyone played this exact card, challenge and shuffle." : filed ? `This issue's official result: ${filed.won ? `a win in ${filed.rounds} rounds` : `a loss in round ${filed.rounds}`}. Practice leaves it as filed.` : "This is a practice result."}</p></header>
    {challenge && <ChallengeResult filing={challenge} card={todaysBout(result.day).card} />}
    <Strip marks={shown.strip} />
    <dl className="daily-receipt-facts"><div><dt>Streak</dt><dd>{streak.played} {streak.played === 1 ? "day" : "days"}</dd></div><div><dt>Win streak</dt><dd>{streak.wins}</dd></div><div><dt>Biggest hit</dt><dd>{shown.biggestHit}</dd></div></dl>
    <div className="daily-receipt-actions">{filed && <ShareButton result={filed} label="Share the official receipt" quiet />}{filed && <button type="button" className="button ghost" onClick={() => launchDailyBout(todaysBout(result.day), true, setup.event?.from)}>Retry for the card</button>}<LeadOn label={setup.event?.from === "#today" ? "Back to Today" : "Daily Bout desk"} onPress={() => navigate({ page: setup.event?.from === "#today" ? "today" : "daily" })} /></div>
  </section>;
}

export function untilNextBout(now: number) {
  const left = untilLocalMidnight(now);
  if (left < 60_000) return "under a minute";
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

function Standee({ catalogId, side }: { catalogId: string; side: "left" | "right" }) {
  const card = byId.get(catalogId);
  if (!card) return null;
  const art = fighterIllustrationUrl(card);
  return <figure className={`daily-standee daily-standee--${side}`}>
    <img src={art ?? artistUrl(card)} alt="" decoding="async" {...facingProps(art)} />
    <figcaption><span className="daily-fighter-role">{side === "left" ? "You" : "Opponent"}</span><b>{card.name}</b><span>ATK&nbsp;{card.stats?.ATK ?? "—"} · DEF&nbsp;{card.stats?.DEF ?? "—"} · SPD&nbsp;{card.stats?.Speed ?? "—"}</span></figcaption>
  </figure>;
}

export function WeeklyReviewLink() {
  const edition = useMatchEdition("weekly");
  const reviewOpensAt = useOpensAt({ page: "review" });
  if (reviewOpensAt !== null) return <LockedEntry level={reviewOpensAt}>{REVIEW.title}</LockedEntry>;
  const record = readReview();
  const { bossId } = reviewFor(record.week, edition);
  const boss = byId.get(bossId);
  const art = boss && (fighterIllustrationUrl(boss) ?? artistUrl(boss));
  const left = attemptsLeft(record);
  return <a className="daily-review-link" href={serializeRoute({ page: "review" })}>
    <span className="daily-review-copy">
      <span className="eyebrow">{REVIEW.title}</span>
      <strong>{fighterName(bossId)}</strong>
      <span className="daily-review-status">{REVIEW.bossHp} HP · {record.active ? "Resume review" : left ? `${left} ${left === 1 ? "attempt" : "attempts"} left` : "Back tomorrow"}</span>
      <span>{reviewScoreGoal(record.best)}</span>
    </span>
    {art && <span className="daily-review-art" aria-hidden="true"><img src={art} alt="" loading="lazy" decoding="async" /></span>}
    <span className="daily-review-arrow" aria-hidden="true">→</span>
  </a>;
}

/** A running streak as a brass chip ("Day 4 streak, keep it alive"); nothing before the first filed day. */
export function StreakChip({ text }: { text: string | null }) {
  return text ? <span className="daily-streak-chip">{text}</span> : null;
}

/**
 * The Daily Bout desk's fight bar: today's result, the one fight button and the streak at stake. On an upright phone it
 * is the screen's action row; elsewhere it is pinned above the thumb bar on phones (`.pf-pinned-cta`) so the action is
 * in reach however far the poster scrolls. What a win pays is not in it (DailyWinPay), so the bar stays one button tall.
 */
function DailyFight({ bout, result, streak, pinned }: { bout: ReturnType<typeof todaysBout>; result: DailyResult | undefined; streak: ReturnType<typeof streaks>; pinned: boolean }) {
  const { stake } = streakWords(streak, Boolean(result));
  const fight = useLaunchPress(() => launchDailyBout(bout, Boolean(result)));
  return <div className={`daily-hero-fight${pinned ? " pf-pinned-cta" : ""}`}>
    {result && <p className="daily-bout-status">{result.won ? "Won" : "Lost"} today's official bout in {result.rounds} {result.rounds === 1 ? "round" : "rounds"} <AssistedStamp result={result} /></p>}
    <button type="button" className="bout-fight" {...WARM_ON_INTENT} {...fight.buttonProps} onClick={fight.press}>{dailyBoutAction(bout, Boolean(result))} <span aria-hidden="true">→</span><LaunchNote shown={fight.settingUp} /></button><LaunchStatus shown={fight.settingUp} />
    {stake && <p className="daily-stake">{stake}</p>}
  </div>;
}

/** What a win pays, in the card above the fight bar, never in the pinned bar or the screen's action row (Mobile-121). The
 *  official bout pays once; a practice retry pays nothing, so only the official one says what a win pays. */
function DailyWinPay({ bout, result }: { bout: ReturnType<typeof todaysBout>; result: DailyResult | undefined }) {
  const winLine = result ? null : winPayLine(dailyLaunchRequest(bout, false, "#today/daily", (_activity, table) => table));
  return winLine ? <p className="daily-win-pay">{winLine}</p> : null;
}

/** The Daily Bout's attendance record: the streak facts and the last 14 days (the Daily Bout page and Today share it). */
export function AttendanceRecord({ record, today }: { record: DailyRecord; today: number }) {
  const streak = streaks(record, today);
  const history = Array.from({ length: 14 }, (_, index) => today - 13 + index);
  const [selected, setSelected] = useState<number | null>(null);
  const filing = selected === null || !history.includes(selected) ? undefined : record.results[selected];
  return <>
    {streak.total > 0 && <dl className="daily-receipt-facts"><div><dt>Win streak</dt><dd>{streak.wins}</dd></div><div><dt>Bouts filed</dt><dd>{streak.total}</dd></div><div><dt>Wins</dt><dd>{streak.totalWins}</dd></div></dl>}
    <ol className="daily-calendar" aria-label="The last 14 days">
      {history.map((day) => {
        const entry = record.results[day];
        const outcome = entry ? (entry.won ? "is-won" : "is-lost") : "is-empty";
        return <li key={day} aria-current={day === today ? "date" : undefined} className={`${outcome}${day === today ? " is-today" : ""}`}>
          {entry ? <button type="button" aria-pressed={selected === day} onClick={() => setSelected(day)}>
            <small>{dayLabel(day)}</small><b>{entry.won ? "WON" : "LOST"}</b>
            {entry.assisted && <><i className="daily-assisted-mark" aria-hidden="true">A</i><span className="sr-only">Assisted</span></>}
          </button> : <><small>{dayLabel(day)}</small><b aria-hidden={day === today ? "true" : undefined}>—</b>{day === today && <span className="sr-only">Today, not filed yet</span>}</>}
        </li>;
      })}
    </ol>
    {history.some((day) => record.results[day]?.assisted) && <p className="daily-assisted-legend"><b>A</b> = Assisted. Auto played some of the turns.</p>}
    {filing && <div className="daily-history-filing" aria-live="polite"><strong>{dayLabel(filing.day)} · {filing.won ? "Won" : "Lost"} in {filing.rounds} {filing.rounds === 1 ? "round" : "rounds"}</strong> <AssistedStamp result={filing} /><p>{fighterName(filing.fighterId)} vs {fighterName(filing.opponentId)} · Biggest hit {filing.biggestHit}</p><Strip marks={filing.strip} /></div>}
  </>;
}

/** The Daily Bout desk. `weekPage`: the weekly binder page, mounted by the desk route (app/today/daily-desk.tsx) so
 *  the mat, which loads this module for the Daily receipt, never carries it. */
export default function DailyBoutPage({ weekPage = null }: { weekPage?: ReactNode }) {
  const now = useDailyClock();
  const today = localDayNumber(now);
  const bout = todaysBout(today);
  const talk = faceOff(bout.fighterId, bout.opponentId, bout.seed);
  const record = useDailyRecord();
  const result = record.results[today];
  const streak = streaks(record, today);
  // Upright phones: one screen (APP-FEEL). The poster and the record scroll in its body; Fight is its action row.
  const screen = usePfScreen();
  const fight = <DailyFight bout={bout} result={result} streak={streak} pinned={!screen} />;
  return <main className={`page-shell shell daily-page${screen ? " is-screen" : ""}`} aria-labelledby="daily-title">
    <PfScreen action={screen ? fight : undefined}>
    <section className="daily-hero" aria-labelledby="daily-title">
      <header className="daily-hero-heading">
        <span className="daily-issue">Daily Bout #{bout.number}</span>
        <h1 id="daily-title">The Daily Bout</h1>
        <p className="daily-deckline">{bout.type.name} <span aria-hidden="true">·</span> {dayLabel(today)}</p>
      </header>
      <DailyWinPay bout={bout} result={result} />
      <div className="daily-ring" role="group" aria-label={`${fighterName(bout.fighterId)} versus ${fighterName(bout.opponentId)}`}>
        <Standee catalogId={bout.fighterId} side="left" />
        <b className="daily-vs" aria-hidden="true">VS</b>
        <Standee catalogId={bout.opponentId} side="right" />
        {talk.rivalry && <p className="daily-rivalry"><b>{talk.rivalry.name}</b>{talk.left && <span>{fighterName(bout.fighterId)}: “{talk.left}”</span>}</p>}
      </div>
      <div className="daily-hero-challenge">
        <div className="daily-hero-card"><ChallengeCardFace catalogId={bout.card.catalogId} /></div>
        <ChallengeBrief challenge={bout} heading="h2" />
      </div>
      {!screen && fight}
      <DailyHeroActions now={now} bout={bout} talk={talk} result={result} streak={streak} />
    </section>

    <div className="daily-columns">
      <section className="daily-panel" aria-labelledby="daily-today-title">
        <span className="eyebrow">Today's Daily Bout</span>
        <h2 id="daily-today-title">{result ? (result.won ? `Won in ${result.rounds} rounds` : `Filed under defeated, round ${result.rounds}`) : "Not filed yet"} <AssistedStamp result={result} /></h2>
        {result ? <><Strip marks={result.strip} /><p>{result.won ? `${result.hpLeft} HP to spare.` : `The opponent kept ${result.opponentHpLeft} HP.`} Biggest hit: {result.biggestHit}.</p><ShareButton result={result} /></> : <p>The first bout you finish today is your official result. Retry for the card; your streak keeps the first result.</p>}
        {Boolean(result?.strip.length) && <p className="daily-legend"><span className="is-hit" /> you out-hit them <span className="is-hurt" /> they out-hit you <span className="is-even" /> even <span className="is-ko">★</span> K.O. <span className="is-down">✕</span> you went down</p>}
      </section>

      <section className="daily-panel" aria-labelledby="daily-streak-title">
        <span className="eyebrow">Attendance record</span>
        <h2 id="daily-streak-title">{streakHeading(streak)}</h2>
        <AttendanceRecord record={record} today={today} />
      </section>
      {weekPage}
    </div>
    {result && <WeeklyReviewLink />}
    </PfScreen>
  </main>;
}

/** Under the fight bar: when the bout resets, what Auto pays, the weekend Night Shift and the bout briefing. */
function DailyHeroActions({ now, bout, talk, result, streak }: { now: number; bout: ReturnType<typeof todaysBout>; talk: ReturnType<typeof faceOff>; result: DailyResult | undefined; streak: ReturnType<typeof streaks> }) {
  return <div className="daily-hero-actions">
    <span className="daily-countdown">Resets at local midnight · {untilNextBout(now)} left <StreakChip text={streakWords(streak, Boolean(result)).chip} /></span>
    <AutoPayLine className="daily-auto-pay" note={dailyAutoNote(autoStylesJson)} />
    {isNightShiftDay(new Date(now)) && <a className="button ghost" href={serializeRoute({ page: "campaigns", story: { view: "night-shift" } })}>Weekend Night Shift</a>}
    <details className="daily-hero-details">
      <summary>Bout briefing</summary>
      <p>Everyone gets the same card, challenge, fighters, shuffle and Market against a Certified computer with the full catalog. Every day's challenge has been won at Certified in a seeded test, so each one can be done.</p>
      <p><strong>Certified difficulty.</strong> {DIFFICULTIES.certified.detail}</p>
      {!talk.rivalry && talk.left && <p><strong>{fighterName(bout.fighterId)}</strong> “{talk.left}”</p>}
      {talk.right && <p><strong>{fighterName(bout.opponentId)}</strong> “{talk.right}”</p>}
    </details>
  </div>;
}
