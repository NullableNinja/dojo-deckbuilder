// The Corporate Ladder's one-tap auto-battle from a stop (the run view's auto filing block): your agent plays the bout
// (app/ladder/ladder-bout.ts), and it is filed (the run, the personnel record, the payroll through the one reward door,
// the Forge ledger). A watched bout is filed when its reel closes, so the reel can offer Take over (docs/auto-play.md
// §4): taking over files nothing here, and the mat files the bout into the run when it ends.
import { useEffect, useRef, useState } from "react";
import { careerStore } from "../career/career";
import { resultIdOf } from "../result/result-id";
import { recordPersonnel } from "../career/personnel";
import { forecastPayoff, previewSealStep } from "../mat/reel-payoff";
import type { Payoff } from "../career/reel-payoff-model";
import { recordForgeMatch, type ForgeMatchRecord } from "../forge/forge-ledger-record";
import { readAutoStyle } from "../mat/auto-battle-controls";
import { autoBattle, takeOverSave, type AutoBout, type Reel } from "./ladder-bout";
import type { useChainAfter } from "./ladder-chain-after";
import { takeOverOnMat } from "./ladder-launch";
import { finishChanceDue, finishSearchLimit, noteFloorOffer } from "./ladder-finish-it";
import { placeLine } from "./ladder-map";
import { currentStop, fieldRunIsCurrent, offTheClockStop, recordBout, stopDefaultView, type FieldRun } from "./ladder-run";
import { shortName, TABLE } from "./ladder-fighters";
import type { Report } from "./ladder-reports";
import { reelWatch } from "./ladder-reel-watch";
import { reelPlannedSeconds } from "../mat/reel-timing";
import { softFailure } from "../platform/soft-failure.ts";
import { filedMeritStamp, ladderFiling, reelForecast, watchPace, type ReelSeen } from "./ladder-merit-stamp";
import { readLadderReelSpeed } from "./ladder-reel-speed";

const NOT_WATCHED: ReelSeen = { watched: false, speed: 1 };

type AutoBattleDeps = { run: FieldRun; watch: boolean; after: ReturnType<typeof useChainAfter>; save: (next: FieldRun | null) => void; setReport: (report: Report | null) => void };

/**
 * File an auto-battled bout: the run moves on, the bout counts for the fighter, and the payroll lands with the story.
 * Saves the run (`save`) and returns it with the bout's report, or null when the run refused the bout (already filed).
 * A reel watched to its end files as `ladder-watched` at the speed it was watched (never charged to the Timesheet,
 * counted by watchedBySpeed; owner, Dec 17: "STOP PENALIZING AUTO"); a reel skipped, or a bout not watched, files as
 * `ladder-auto`.
 */
export function settleAutoBout(run: FieldRun, bout: AutoBout, seen: ReelSeen, save: AutoBattleDeps["save"]): { next: FieldRun; report: Report } | null {
  const { watched } = seen;
  const { source, ...filing } = ladderFiling(seen);
  // An off-the-clock stop (stopKinds offTheClock: the grudge match): no Merit, never charged to the Timesheet, and no
  // Forge ledger line.
  const offClock = offTheClockStop(currentStop(run)?.kind);
  const next = recordBout(run, { stop: run.stop, won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.setup.opponentId, auto: true, watched, pace: watchPace(seen) });
  if (next === run) return null;
  recordPersonnel(personnelMatch(bout));
  const payroll = !offClock && bout.receipt && careerStore.get().status === "career" ? careerStore.fileResult(bout.receipt, source, filing) : null;
  // Your agent's use of the Forge Five counts in the Forge's ledger, as auto-battles.
  const forge: ForgeMatchRecord = offClock ? { lines: [], awarded: [] } : recordForgeMatch(bout.session, { auto: true });
  save(next);
  const outcome = next.status === "won" ? "over" : next.status === "lost" ? "lost" : bout.won ? "advanced" : "spare";
  return { next, report: { session: bout.session, watched, won: bout.won, hpAfter: offClock ? next.hp : bout.hpAfter, rounds: bout.rounds, rival: offClock, opponentId: bout.setup.opponentId, payroll, forge, outcome } };
}

/** The bout as it files in your fighter's Personnel record (once per match id and decision count). */
export function personnelMatch(bout: AutoBout) {
  const finished = bout.session.save();
  const game = bout.session.game;
  return { id: resultIdOf(bout.session), saved: finished, events: game.events, winner: game.winner, rounds: game.round, seat: 0, at: new Date().toISOString() };
}

/**
 * The reel closed and filed its bout: the hand-back waits for the page to show the filed run, because each save names
 * the run on screen (a second save in the same tick would be refused as stale). Returns the call that schedules it.
 */
function useHandBackAfterFiling(after: AutoBattleDeps["after"], run: FieldRun) {
  const [handBackDue, setHandBackDue] = useState(false);
  useEffect(() => {
    if (!handBackDue) return;
    setHandBackDue(false);
    after.handBack();
  }, [handBackDue, run]); // eslint-disable-line react-hooks/exhaustive-deps
  return () => setHandBackDue(true);
}

const pageIsHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

/**
 * Whether the reel on screen is being watched: Skip, Escape or the page hidden while it plays file it as not watched;
 * its speed (the 2x toggle) and its last beat are reported here too.
 */
function useReelWatch(reel: Reel | null) {
  const seen = useRef(reelWatch());
  useEffect(() => {
    if (!reel || typeof document === "undefined") return;
    const onVisibility = () => { if (pageIsHidden()) seen.current.pageHidden(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [reel]);
  /** The reel showed beat `index`: its last beat makes the verdict final (hiding the page after it changes nothing). */
  const beat = (index: number) => { if (reel && index >= reel.beats.length - 1) seen.current.finish(); };
  const verdict = (): ReelSeen => ({ watched: seen.current.watched(), speed: seen.current.speed(), seconds: seen.current.seconds(), ...(reel ? { planned: reelPlannedSeconds(reel.beats, reel.maxHp), beats: reel.beats.length } : {}) });
  return { seen, verdict, skip: () => seen.current.skip(), pace: (speed: number) => seen.current.pace(speed), played: (seconds: number) => seen.current.played(seconds), beat };
}

/**
 * The "+N Merit" on the reel's finished frame (ladder-merit-stamp.ts) and its payoff beat (app/career/reel-payoff.ts), for
 * the bout the reel will file: worked out one beat early, so they are there as the finish frame lands, and again at the
 * last beat, when the watch verdict is final. Both read the filing's forecast, since the bout files when the reel closes.
 * A grudge match is off the clock: no stamp, and a payoff of its seal only.
 */
/**
 * What filing this stop's bout would pay and do for the fighter now, as settleAutoBout would file it with this watch
 * verdict: the reel's "+N Merit" stamp and its payoff beat. A grudge match pays nothing, so its payoff is its seal alone.
 */
export function stopReelForecast(bout: AutoBout, rival: boolean, seen: ReelSeen, name: string) {
  const forecast = bout.receipt && !rival ? reelForecast(careerStore, bout.receipt, seen) : null;
  return { merit: filedMeritStamp(forecast), payoff: forecastPayoff(name, forecast, previewSealStep(personnelMatch(bout))) };
}

function useReelStamp(reel: Reel | null, inReel: () => { bout: AutoBout; rival: boolean } | null, verdict: () => ReelSeen, onBeat: (index: number) => void) {
  const [stamp, setStamp] = useState<{ merit: number | null; payoff: Payoff | null }>({ merit: null, payoff: null });
  const worked = useRef<{ reel: Reel; final: boolean } | null>(null);
  useEffect(() => setStamp({ merit: null, payoff: null }), [reel]);
  const beat = (index: number) => {
    onBeat(index);
    const pending = inReel();
    const last = reel ? reel.beats.length - 1 : -1;
    if (!reel || index < last - 1 || !pending) return;
    const final = index >= last;
    if (worked.current?.reel === reel && (worked.current.final || !final)) return;
    worked.current = { reel, final };
    // A preview: if it cannot be worked out, the reel finishes with Won / Lost and no payoff, and still files on close.
    try { setStamp(stopReelForecast(pending.bout, pending.rival, verdict(), shortName(reel.ids[0]))); } catch (error) { softFailure("ladder-reel-stamp", error); }
  };
  return { stamp: stamp.merit, payoff: stamp.payoff, beat };
}

export function useAutoBattle({ run, watch, after, save, setReport }: AutoBattleDeps) {
  const [reel, setReel] = useState<Reel | null>(null);
  const [battling, setBattling] = useState(false);
  const [autoError, setAutoError] = useState(false);
  /** Where the bout in the reel was fought ("The Toner Annex, Floor 2½"): the run has moved on by the time it plays. */
  const [reelPlace, setReelPlace] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  /** The bout in the reel, filed when the reel closes, or never if the player takes over from it. */
  const inReel = useRef<{ bout: AutoBout; rival: boolean; file: (seen: ReelSeen, promised: number | null) => void } | null>(null);
  const { seen: reelSeen, verdict, skip: reelSkip, pace: reelPace, played: reelPlayed, beat: watchBeat } = useReelWatch(reel);
  const { stamp: reelStamp, payoff: reelPayoff, beat: reelBeat } = useReelStamp(reel, () => inReel.current, verdict, watchBeat);
  const handBackSoon = useHandBackAfterFiling(after, run);
  const stop = currentStop(run);
  const auto = () => {
    if (battling || timer.current !== undefined || !stop) return;
    setBattling(true);
    // Let the "battling" stamp paint before the engine runs the bout.
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      try {
        if (!fieldRunIsCurrent(run)) return;
        // Your agent is your own Auto style (the one the mat's Auto plays), on its Ladder habits.
        // A stop kind with defaultView "reel" (the grudge match: "Watch the reel") plays in the reel, whatever the switch says.
        const watched = watch || stopDefaultView(stop.kind) === "reel";
        const bout = autoBattle(run, { table: TABLE(run), style: readAutoStyle(careerStore.get().state?.profileId ?? "").id, names: shortName, finishChance: finishChanceDue(run, watched), finishLimit: finishSearchLimit() });
        noteFloorOffer(run, bout.reel);
        setReelPlace(placeLine(run));
        // A watched bout is filed when its reel closes: until then the player may take it over (docs/auto-play.md §4).
        if (watched) { reelSeen.current.start(pageIsHidden()); reelSeen.current.pace(readLadderReelSpeed()); inReel.current = { bout, rival: offTheClockStop(stop.kind), file: (seen, promised) => fileBout(bout, seen, promised) }; setReel(bout.reel); } else fileBout(bout, NOT_WATCHED);
        setAutoError(false);
      } catch (error) { console.error("Corporate Ladder auto-battle", error); setAutoError(true); }
      finally { setBattling(false); }
    }, 60);
  };
  /** File an auto-battled bout (settleAutoBout), then show its report and hand back once the page has the filed run. */
  const fileBout = (bout: AutoBout, seen: ReelSeen, promised: number | null = null) => {
    if (!fieldRunIsCurrent(run)) return;
    const filed = settleAutoBout(run, bout, seen, save);
    if (!filed) return;
    after.filed(filed.next, filed.report.outcome);
    handBackSoon();
    setReport({ ...filed.report, promised });
  };
  /** The reel closed (its finish, or after Skip or Escape): the bout files now, as watched unless it was skipped or hidden, and the run carries on. */
  const reelClosed = () => {
    const pending = inReel.current;
    inReel.current = null;
    try { pending?.file(verdict(), reelStamp); } catch (error) { console.error("Corporate Ladder auto-battle", error); setAutoError(true); }
    setReel(null);
  };
  /** Take over from the beat on screen: nothing is filed here; the mat files the bout into the run when it ends. */
  const takeOver = (eventIndex: number) => {
    const pending = inReel.current;
    if (!pending || !fieldRunIsCurrent(run)) return;
    takeOverOnMat(run, takeOverSave(pending.bout, eventIndex), TABLE(run), () => { inReel.current = null; });
  };
  return { reel, reelPlace, battling, autoError, auto, reelClosed, reelSkip, reelPace, reelPlayed, reelBeat, reelStamp, reelPayoff, takeOver };
}
