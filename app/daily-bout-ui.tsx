// The Daily Bout page (#daily), the receipt on the mat's result, and the launch hand-off. Every number comes
// from app/daily-bout.ts and the engine's event log; nothing here decides a rule.
import { useEffect, useMemo, useState } from "react";
import { artistUrl, fighterIllustrationUrl } from "./card-art";
import { biggestHit, dailyNumber, dayLabel, roundStrip, shareText, streaks, utcDay, DAY_MS, type DailyMark, type DailyResult } from "./daily-bout.ts";
import { fileDailyResult, useDailyRecord } from "./daily-store.ts";
import { fighterById as byId, fighterName, launchDailyBout, todaysBout } from "./daily-launch.ts";
import { navigate, serializeRoute } from "./routing";
import { faceOff } from "./fighter-voices.ts";
import { playFoley } from "./paper-foley";
import type { EngineGame, SessionSetup } from "./engine-session.ts";
import "./daily-bout.css";

/** The Daily Bout result of a finished game, or null for any other match. */
export function dailyResultOf(game: EngineGame, setup: SessionSetup, human = 0): DailyResult | null {
  if (setup.event?.kind !== "daily" || game.winner === null || typeof setup.event.day !== "number") return null;
  const won = game.winner === human;
  const opponent = game.players.find((seat) => seat.id !== human)!;
  return {
    day: setup.event.day, won, rounds: game.round, hpLeft: Math.max(0, game.players[human].hp), opponentHpLeft: Math.max(0, opponent.hp),
    strip: roundStrip(game.events, human, game.round, won), biggestHit: biggestHit(game.events, human),
    fighterId: setup.fighters[human], opponentId: setup.fighters[opponent.id] ?? opponent.character.catalogId,
  };
}

const MARK_LABEL: Record<DailyMark, string> = { hit: "You out-hit them", hurt: "They out-hit you", even: "Even round", ko: "Knockout", down: "You went down" };

function Strip({ marks }: { marks: DailyMark[] }) {
  return <ol className="daily-strip" aria-label={`Round by round: ${marks.map((mark, index) => `round ${index + 1}, ${MARK_LABEL[mark]}`).join("; ")}`}>
    {marks.map((mark, index) => <li key={index} className={`is-${mark}`} title={`Round ${index + 1}: ${MARK_LABEL[mark]}`}><span aria-hidden="true">{mark === "ko" ? "★" : mark === "down" ? "✕" : ""}</span></li>)}
  </ol>;
}

function shareUrl() {
  return `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "daily" })}`;
}

/** Share with the system sheet when there is one, else copy to the clipboard. Returns what happened. */
async function shareResult(result: DailyResult): Promise<"shared" | "copied" | "failed"> {
  const text = shareText(result, { fighter: fighterName(result.fighterId), opponent: fighterName(result.opponentId) }, shareUrl());
  try {
    if (typeof navigator.share === "function") { await navigator.share({ text }); return "shared"; }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch (error) {
    if ((error as Error)?.name === "AbortError") return "failed";
    try { await navigator.clipboard.writeText(text); return "copied"; } catch { return "failed"; }
  }
}

function ShareButton({ result }: { result: DailyResult }) {
  const [state, setState] = useState<"idle" | "shared" | "copied" | "failed">("idle");
  return <span className="daily-share">
    <button type="button" className="button primary" onClick={async () => { const outcome = await shareResult(result); setState(outcome); if (outcome !== "failed") playFoley("stamp", 0.8); }}>Share the receipt</button>
    <span role="status" aria-live="polite">{state === "copied" ? "Copied to your clipboard." : state === "shared" ? "Sent." : state === "failed" ? "Sharing was cancelled." : ""}</span>
  </span>;
}

/** Whether a finished game was filed as its day's official result (kept per game, so a re-render never re-files it). */
const officialFilings = new WeakMap<EngineGame, boolean>();

/** On the mat's result: files the day's result once and shows the strip, the streak and the share button. */
export function DailyReceipt({ game, setup }: { game: EngineGame; setup: SessionSetup }) {
  const result = useMemo(() => dailyResultOf(game, setup), [game, setup]);
  const [official, setOfficial] = useState(() => officialFilings.get(game) ?? false);
  useEffect(() => {
    if (!result || officialFilings.has(game)) return;
    const filed = fileDailyResult(result);
    officialFilings.set(game, filed);
    setOfficial(filed);
  }, [game, result]);
  const record = useDailyRecord();
  if (!result) return null;
  const filed = record.results[result.day] ?? result;
  const streak = streaks(record, utcDay());
  return <section className="daily-receipt" aria-labelledby="daily-receipt-title">
    <header><span className="eyebrow">Paper-Fu Daily #{dailyNumber(result.day)} · {dayLabel(result.day)}</span><h3 id="daily-receipt-title">{official ? "Official result filed" : "Practice run"}</h3>
      <p>{official ? "The first finished bout of the day is the one that counts. Everyone played this exact shuffle." : `Today's official result was already filed: ${filed.won ? `a win in ${filed.rounds} rounds` : `a loss in round ${filed.rounds}`}. Replays are practice.`}</p></header>
    <Strip marks={filed.strip} />
    <dl className="daily-receipt-facts"><div><dt>Streak</dt><dd>{streak.played} {streak.played === 1 ? "day" : "days"}</dd></div><div><dt>Win streak</dt><dd>{streak.wins}</dd></div><div><dt>Biggest hit</dt><dd>{filed.biggestHit}</dd></div></dl>
    <div className="daily-receipt-actions"><ShareButton result={filed} /><button type="button" className="button ghost" onClick={() => navigate({ page: "daily" })}>Daily Bout desk</button></div>
  </section>;
}

function untilNextBout(now: number) {
  const left = (utcDay(now) + 1) * DAY_MS - now;
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

function Standee({ catalogId, side, line }: { catalogId: string; side: "left" | "right"; line?: string | null }) {
  const card = byId.get(catalogId);
  if (!card) return null;
  return <figure className={`daily-standee daily-standee--${side}`}>
    {line && <blockquote className="daily-taunt">“{line}”</blockquote>}
    <img src={fighterIllustrationUrl(card) ?? artistUrl(card)} alt="" decoding="async" />
    <figcaption><b>{card.name}</b><span>ATK {card.stats?.ATK ?? "—"} · DEF {card.stats?.DEF ?? "—"} · SPD {card.stats?.Speed ?? "—"}</span></figcaption>
  </figure>;
}

export default function DailyBoutPage() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);
  const today = utcDay(now);
  const bout = todaysBout(today);
  const talk = faceOff(bout.fighterId, bout.opponentId, bout.seed);
  const record = useDailyRecord();
  const result = record.results[today];
  const streak = streaks(record, today);
  const history = Array.from({ length: 14 }, (_, index) => today - 13 + index);
  let savedGame = false;
  try { savedGame = Boolean(window.localStorage.getItem("ddb-engine-duel")); } catch { /* storage blocked */ }
  return <main className="page-shell shell daily-page" aria-labelledby="daily-title">
    <section className="daily-hero">
      <div className="daily-hero-copy">
        <span className="eyebrow">Paper-Fu Daily #{bout.number} · {dayLabel(today)} · same for everyone</span>
        <h1 id="daily-title">The Daily Bout</h1>
        <p>One fight a day. Everyone gets the same two fighters, the same shuffle, the same Market and the same opening scene, against a Certified computer with the full catalog. Only your decisions differ.</p>
        <div className="daily-hero-actions">
          <button type="button" className="bout-fight" onClick={() => launchDailyBout(bout)}>{result ? "Practice today's bout" : "Fight today's bout"} <span aria-hidden="true">→</span></button>
          <span className="daily-countdown">Next bout in {untilNextBout(now)}</span>
        </div>
        {savedGame && <p className="daily-warning">Starting the Daily Bout replaces the match you have in progress.</p>}
      </div>
      <div className="daily-ring" aria-label={`${fighterName(bout.fighterId)} versus ${fighterName(bout.opponentId)}`}>
        <Standee catalogId={bout.fighterId} side="left" line={talk.left} />
        <b className="daily-vs" aria-hidden="true">VS</b>
        <Standee catalogId={bout.opponentId} side="right" line={talk.right} />
        {talk.rivalry && <p className="daily-rivalry">Rivalry on file: <b>{talk.rivalry.name}</b></p>}
      </div>
    </section>

    <div className="daily-columns">
      <section className="daily-panel" aria-labelledby="daily-today-title">
        <span className="eyebrow">Today's filing</span>
        <h2 id="daily-today-title">{result ? (result.won ? `Won in ${result.rounds} rounds` : `Filed under defeated, round ${result.rounds}`) : "Not filed yet"}</h2>
        {result ? <><Strip marks={result.strip} /><p>{result.won ? `${result.hpLeft} HP to spare.` : `The opponent kept ${result.opponentHpLeft} HP.`} Biggest hit: {result.biggestHit}.</p><ShareButton result={result} /></> : <p>The first bout you finish today is your official result. Replays after that are practice.</p>}
        <p className="daily-legend"><span className="is-hit" /> you out-hit them <span className="is-hurt" /> they out-hit you <span className="is-even" /> even <span className="is-ko">★</span> K.O.</p>
      </section>

      <section className="daily-panel" aria-labelledby="daily-streak-title">
        <span className="eyebrow">Attendance record</span>
        <h2 id="daily-streak-title">{streak.played}-day streak</h2>
        <dl className="daily-receipt-facts"><div><dt>Win streak</dt><dd>{streak.wins}</dd></div><div><dt>Bouts filed</dt><dd>{streak.total}</dd></div><div><dt>Wins</dt><dd>{streak.totalWins}</dd></div></dl>
        <ol className="daily-calendar" aria-label="The last 14 days">
          {history.map((day) => { const entry = record.results[day]; return <li key={day} className={entry ? (entry.won ? "is-won" : "is-lost") : day === today ? "is-today" : "is-empty"}><small>{dayLabel(day)}</small><b>{entry ? (entry.won ? "WON" : "LOST") : day === today ? "TODAY" : "—"}</b></li>; })}
        </ol>
      </section>
    </div>
  </main>;
}
