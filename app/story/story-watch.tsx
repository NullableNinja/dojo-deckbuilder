// Watching a Story Mode v2 bout (framework §3.6 "Watch"): the same bout the mat would deal (the engine's boutSetup, as
// the protagonist on a Story loan) played out by the computer on both seats with the real rules engine, then shown as
// the bout reel the Corporate Ladder uses (app/story/story-bout-play.ts plays it). The result is the engine's, so watching the
// same bout again gives the same result. Loaded only when Watch is pressed,
// so the board never carries the match runtime.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { reelBeats, type HpSnapshot, type ReelStatus } from "../mat/bout-reel";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { SavedSession } from "../mat/engine-session";
import { encodeReplay } from "../replay/replay-code.ts";
import { archiveMatch } from "../replay/replay-archive.ts";
import type { ArtCard } from "../cards/card-art";
import { sagaCard, sagaNames } from "./story-assets";
import { sagaTable, type SagaBout } from "./story-launch";
import { storyBoutEvent } from "./story-chapter";
import { personnelFiling, type PersonnelFiling } from "../career/personnel-filing";
import { handBackToRingside, outcomeOf, playOnTape, reelWatchRecord, sagaBoutSession, storyReceipt, takeOverAtBeat, type AutoReceipt, type WatchRecord } from "./story-bout-play";
import { readSagaPrefs, withSpeed, writeSagaPrefs } from "./story-prefs";
import { StopAfterToggle } from "./story-auto-continue";
import { storyAutoPayLine } from "./story-pay";
import { createSpeedLog } from "./speed-log.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { keepAside } from "../platform/unreadable-saves.ts";
import { forgetReelPosition, keepReelPosition, reelPosition } from "../mat/reel-position.ts";
import { STORY_REELS } from "./story-store";
import { fileOnceAtEnd } from "./watch-filing.ts";
import type { Payroll } from "../career/career.ts";
import type { BoutFiled } from "./story-play";
import { filedPayoff } from "../mat/reel-payoff";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { ENGINE_DUEL_STORAGE_KEY } from "../play/launch-queue";
import { formatAmount } from "../ui/amount.ts";

// The report sheet (the mat's payroll slip) stays out of the reel's bundle: it is fetched as the reel reaches its last
// beat, so "See the report" opens it at once.
const RingsideReport = lazyWithRetry(() => import("./ringside-report"));

/**
 * Plays the whole bout on the engine with the computer on both seats, in the run's printing, on tape; the reel and the
 * result. Handed back (`from`, the mat's save of a bout taken over): it plays on from there under the judgement it was
 * watched with, and the reel and the tape start at the hand-back.
 */
function watchBout(bout: SagaBout, key: string, from?: SavedSession | null) {
  const back = from ? handBackToRingside(from) : null;
  // A mat save that no longer replays can't hand back: the bout is watched from the start, and the hand-played part
  // is kept aside (the player is told) before the mat's save is let go.
  if (from && !back) keepAside(ENGINE_DUEL_STORAGE_KEY, JSON.stringify(from), "match");
  const { session, game } = back ?? sagaBoutSession(bout, sagaTable(), storyBoutEvent(bout, key));
  const fromEvent = back?.fromEvent ?? 0;
  const hpNow = (): [number, number] => [game.players[0].hp, game.players[1].hp];
  const start = hpNow();
  const startStatus = statusOf(game);
  const snapshots: HpSnapshot[] = [];
  const tape = playOnTape(session, game, () => snapshots.push({ events: game.events.length, hp: hpNow(), status: statusOf(game) }));
  return {
    beats: reelBeats({ events: game.events, snapshots, start, winner: game.winner, reason: game.reason }).filter((beat) => !("at" in beat) || beat.at >= fromEvent), start, startStatus,
    handedBack: back ? { round: back.round } : null,
    maxHp: [game.players[0].maxHp, game.players[1].maxHp] as [number, number],
    outcome: outcomeOf(game), session,
    /** Take over at the beat on screen: the cut is a lookup on the tape. */
    takeOver: (eventIndex: number, watch: WatchRecord) => takeOverAtBeat(session, tape, eventIndex, watch),
    // The receipt is written when the reel closes, with how it was watched (beats at each speed, any part skipped).
    receipt: (watch: WatchRecord) => storyReceipt(session, watch),
  };
}

type StatusGame = {
  players: { beltIndex?: number; hand: unknown[]; trainingStripes?: { held?: number } }[];
  definition?: { progression?: { belts?: { name?: string; id?: string }[] } };
  currentLocation?: { name?: string } | null;
  momentum?: (seat: unknown) => number;
  comboRules?: { momentum?: { cap?: number } } | null;
};

/** The status strip's facts now (SM2-132): Belts and stripes, Momentum when the printing has it, location, hands. */
function statusOf(raw: unknown): ReelStatus {
  const game = raw as StatusGame;
  const belts = game.definition?.progression?.belts ?? [];
  const beltOf = (seat: number) => { const belt = belts[game.players[seat].beltIndex ?? 0]; return belt?.name ?? belt?.id ?? "White"; };
  const momentum = game.comboRules && game.momentum ? [game.momentum(game.players[0]), game.momentum(game.players[1])] as [number, number] : null;
  return {
    belts: [beltOf(0), beltOf(1)], stripes: [game.players[0].trainingStripes?.held ?? 0, game.players[1].trainingStripes?.held ?? 0],
    momentum, momentumCap: momentum ? game.comboRules?.momentum?.cap ?? null : null,
    location: game.currentLocation?.name ?? null, hands: [game.players[0].hand.length, game.players[1].hand.length],
  };
}

const reelFighter = (id: string, maxHp: number) => ({ card: sagaCard(id) as unknown as ArtCard, name: sagaNames.fighter(id), maxHp });

/** A watched bout joins the device's archive as a replay code, so the Highlight Binder can keep it (SM2-159). */
function archiveWatched(session: ReturnType<typeof sagaBoutSession>["session"], won: boolean, place: string) {
  const saved = session.save();
  const { event } = saved.setup;
  const context = event?.context ?? (place ? { title: `Story Mode · ${place}`, facts: [] } : undefined);
  const replay = event && context ? { ...saved, setup: { ...saved.setup, event: { ...event, context } } } : saved;
  void encodeReplay(replay).then((code) => {
    if (!code) return;
    archiveMatch({ id: `${saved.setup.mode}:${saved.setup.seed}:${saved.setup.fighters.join("+")}`, at: new Date().toISOString(), mode: saved.setup.mode, fighters: saved.setup.fighters, human: 0, winner: won ? 0 : 1, rounds: session.game.round, code, event: "saga" });
  }).catch((error) => softFailure("saga-watch-archive", error));
}

/**
 * Auto-continue's Brief view (story-auto-continue.tsx): the bout Watch would show, played out with no reel. Nobody
 * watches it, so its receipt says so (every turn skipped), as Quick-file's does: Story's one Auto pay rule then pays it
 * the same Merit and the same unwatched level credit as Quick-file (lead, Dec 22: an honest receipt).
 */
export function briefBout(bout: SagaBout, key: string, place: string) {
  const watched = watchBout(bout, key);
  archiveWatched(watched.session, watched.outcome.won, place);
  return { ...watched.outcome, receipt: watched.receipt({ skippedShare: 1 }), filing: personnelFiling(watched.session) };
}

/**
 * The watched bout as the bout reel; the result is filed at its last beat. "See the report" opens what the bout paid (the
 * payroll slip the mat shows), and closing that goes back to the board. `onward`: Auto-continue's reel, which closes
 * itself and shows its pay in the run's total instead. `carryOn`: a bout the player chose to watch while Auto-continue
 * is on: one tap, "Carry on", goes back to the board, with "See the report" a link beside it (lead, Dec 22).
 */
export default function SagaWatch({ bout, boutKey, place, onFile, onClose, onOutcome, onTakeOver, from = null, onward = false, carryOn = false }: {
  bout: SagaBout; boutKey: string; place: string;
  /** Files the result: once, when the reel reaches its end (or on a close before it), so leaving on the result keeps it. */
  onFile: (result: { won: boolean; hpAfter: number; opponentHpAfter?: number; receipt?: AutoReceipt | null; filing?: PersonnelFiling | null }) => BoutFiled | null | void;
  /** The reel closes ("See the report", "Carry on"); the result is already filed. */
  onClose: () => void;
  /** The bout's result, told once when the reel opens (the bout is played whole first), for work done ahead. Never shown. */
  onOutcome?: (outcome: { won: boolean; hpAfter: number; opponentHpAfter?: number }) => void;
  /** Take over (SM2-133): the bout as a save the mat resumes at the beat on screen, with the player in the seat. */
  onTakeOver?: (save: SavedSession) => void;
  /** Hand back (SM2-134): the mat's save of a bout the player took over; Ringside plays on from it. */
  from?: SavedSession | null;
  onward?: boolean;
  carryOn?: boolean;
}) {
  const watched = useMemo(() => watchBout(bout, boutKey, from), [bout, boutKey, from]);
  const [foresee] = useState(() => onOutcome);
  useEffect(() => { foresee?.(watched.outcome); }, [watched, foresee]);
  // The rate this kind of bout was last watched at (fights 2×, elites and the boss 1× until changed).
  const speed = readSagaPrefs().speeds[bout.kind as keyof ReturnType<typeof readSagaPrefs>["speeds"]] ?? 1;
  // How it was watched, for the receipt (level credit by the time watched at each speed) and the share skipped.
  // Made once per reel: picking a speed rewrites the saved preference, which changes `speed` on the next render.
  // A reel left mid-bout (a reload, an app the phone closed) goes on from its beat, with its watch so far.
  const [resumed] = useState(() => (from ? null : reelPosition(STORY_REELS, boutKey)));
  const [speeds] = useState(() => createSpeedLog(speed, resumed?.speedRuns));
  const skipped = useRef(0);
  const watchedSeconds = useRef(resumed?.watchedSeconds ?? 0);
  const [report, setReport] = useState<Payroll | null>(null);
  const [filing] = useState(() => fileOnceAtEnd(() => {
    forgetReelPosition(STORY_REELS, boutKey);
    archiveWatched(watched.session, watched.outcome.won, place);
    return onFile({ ...watched.outcome, receipt: watched.receipt(reelWatchRecord(speeds.runs(), skipped.current, watchedSeconds.current)), filing: personnelFiling(watched.session) }) ?? null;
  }));
  const last = watched.beats.length - 1;
  // What the filing at the last beat did, for the reel's payoff beat (docs/decisions/gold-stars/reel-payoff.md).
  const [filed, setFiled] = useState<BoutFiled | null>(null);
  const onBeat = useCallback((index: number) => {
    speeds.beat(index);
    if (index >= last && !onward) void RingsideReport.preload();
    if (!from && index < last) keepReelPosition(STORY_REELS, { key: boutKey, beat: index, speedRuns: speeds.runs(), watchedSeconds: watchedSeconds.current });
    const done = filing.beat(index, last);
    if (done) setFiled(done);
  }, [speeds, filing, last, onward, from, boutKey]);
  const fighters = [reelFighter(bout.protagonistId, watched.maxHp[0]), reelFighter(bout.opponentId, watched.maxHp[1])] as const;
  const payoff = useMemo(() => (filed ? filedPayoff(fighters[0].name, filed.payroll, filed.seal) : null), [filed]); // eslint-disable-line react-hooks/exhaustive-deps
  const payLine = storyAutoPayLine();
  // "See the report" opens the bout's payroll (a too-short bout's reads "No payroll this time", as on the mat). Auto's
  // reel (onward), and a bout with no payroll here (filed already, elsewhere), go straight back.
  const close = () => {
    const paid = filing.close()?.payroll;
    if (!onward && !carryOn && paid) setReport(paid);
    else onClose();
  };
  const openReport = () => {
    const paid = filing.close()?.payroll;
    if (paid) setReport(paid); else onClose();
  };
  if (report) return <Suspense fallback={<p className="saga-watch-loading" role="status">Opening the report…</p>}><RingsideReport payroll={report} onClose={onClose} /></Suspense>;
  // Seconds the reel played on screen, kept on the watch record for measurement (Story credit goes by speed).
  return <BoutReelDialog beats={watched.beats} start={watched.start} place={place} cardName={sagaNames.card} eyebrow={watched.handedBack ? `Story Mode · handed back, round ${watched.handedBack.round} · ${place}` : `Story Mode · watching · ${place}`}
    fighters={[fighters[0], fighters[1]]} payoff={payoff}
    startStatus={watched.startStatus} resumedAt={watched.handedBack?.round} initialBeat={resumed?.beat ?? -1} speed={speed} onSpeed={(next) => { speeds.speed(next); writeSagaPrefs(withSpeed(readSagaPrefs(), bout.kind, next)); }} onBeat={onBeat}
    {...(onward ? { finishLabel: "Carry on", closeAfterMs: 1400 } : {})}
    {...(carryOn && !onward ? { finishLabel: "Carry on", aside: { label: "See the report", onPress: openReport } } : {})}
    onSkip={(share) => { skipped.current = share; }} onWatched={(seconds) => { watchedSeconds.current = (resumed?.watchedSeconds ?? 0) + seconds; }} ticker={onward || payLine ? <>{onward ? <StopAfterToggle /> : null}{payLine ? <p className="saga-note">{payLine}</p> : null}{/* Filed at the K.O.: the reel says what it paid while it is open (the board's ticker sits behind the modal reel). Only
       what it paid: a bout that pays nothing (a quick K.O. under the minimum rounds) shows no pay note, so says none. */}<p className="sr-only" aria-live="polite">{filed?.payroll && filed.payroll.merit > 0 ? `${formatAmount(filed.payroll.merit)} Merit filed.` : ""}</p></> : undefined}
    onTakeOver={onTakeOver ? (eventIndex) => { const save = watched.takeOver(eventIndex, { speedRuns: speeds.runs() }); if (save) { forgetReelPosition(STORY_REELS, boutKey); onTakeOver(save); } } : undefined}
    onClose={close} />;
}
