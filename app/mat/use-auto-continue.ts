// Auto-continue on the Corporate Ladder page (docs/proposals/progression-plan.md §3.3): the player's Standing Orders,
// the paced loop that plays one step at a time (app/mat/auto-continue.ts), the stop card it hands the run back with, and
// the bout the Watch view shows in the reel. The run is saved after every step and carries `autoContinue.on`, so
// leaving the app freezes the loop where it stood and opening the Ladder again resumes it from the saved run. While
// the tab is hidden the loop waits.
import { useEffect, useRef, useState } from "react";
import { careerStore } from "../career/career";
import { recordForgeMatch } from "../forge/forge-ledger-record";
import { autoContinueFloor, type FieldBest, type FieldRun } from "../ladder/ladder-run";
import { autoBattle, takeOverSave, type AutoBout, type Reel, type SessionTable } from "../ladder/ladder-bout";
import { takeOverOnMat } from "../ladder/ladder-launch";
import { chainFiling, chainStep, fileChainBout, markBoutWatched, nextIsFight, startChain, stopChain, withOrders } from "./auto-continue";
import { reelWatch, type ReelWatch } from "../ladder/ladder-reel-watch";
import { chainReelKey, chainReelPlace } from "../ladder/ladder-reel-resume.ts";
import { watchPace, type ReelSeen } from "../ladder/ladder-merit-stamp";
import { reelPlannedSeconds } from "./reel-timing";
import { afterHandBack, readOrdersPreference, writeOrdersPreference, type OrdersView, type StandingOrders, type StopReason } from "../ladder/ladder-orders";
import { recordPersonnel } from "../career/personnel";
import { forecastPayoff, previewSealStep } from "./reel-payoff";
import type { Payoff } from "../career/reel-payoff-model";
import { softFailure } from "../platform/soft-failure.ts";
import { saveStorage } from "../platform/save-store.ts";
import { finishChanceDue, finishSearchLimit, noteChainStarted, noteFloorOffer } from "../ladder/ladder-finish-it";
// A chain that stops hands back: it sends what it filed to the cloud now, not after the sync debounce (sync-schedule.ts).
import { flushCloudSync } from "../platform/cloud-runtime";

const pageHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

/** Milliseconds between steps: Watch leaves time to follow the token; Brief just files. */
const STEP_MS: Record<OrdersView, number> = { watch: 700, brief: 160 };
// In Watch, a bout is filed only when its reel closes: until then the player may take it over (docs/auto-play.md §4).
type PreparedBout = { played: AutoBout; unpaid: boolean };
type PreparedStep = { before: FieldRun; next: ReturnType<typeof chainStep>; bout: PreparedBout | null };

export type AutoContinue = ReturnType<typeof useAutoContinue>;

/** What the Watch reel reports to its watch verdict (app/ladder/ladder-reel-watch.ts), and its place for a reload. */
const reelReports = (seen: { current: ReelWatch }, reel: Reel | null, place: ReturnType<typeof chainReelPlace>) => ({
  /** Skip: it files as auto-continue. */
  reelSkip() { seen.current.skip(); },
  /** Its speed (its rate control): the fastest it ran at sets its credit. */
  reelPace(speed: number) { seen.current.pace(speed); },
  /** Its seconds played on screen, which count toward the level. */
  reelPlayed(seconds: number) { place.played(seconds, seen.current); },
  /** It showed beat `index`: kept for a reload, and its last beat makes the watch verdict final. */
  reelBeat(index: number) { if (!reel) return; place.beat(index, reel.beats.length - 1, seen.current); if (index >= reel.beats.length - 1) seen.current.finish(); },
  /** The beat the reel opens at: a reel left mid-bout (a reload) comes back at its beat. */
  reelStart: place.initialBeat(),
});

/** What the player saw of a Watch reel, as its bout files: watched when on screen to its last beat, never skipped or
 * hidden (closing it early is not watching it), with its seconds and its planned length. */
const watchOf = (seen: ReelWatch, reel: Reel | null): ReelSeen => ({
  watched: seen.watched() && seen.finished(), speed: seen.speed(), seconds: seen.seconds(),
  ...(reel ? { planned: reelPlannedSeconds(reel.beats, reel.maxHp), beats: reel.beats.length } : {}),
});

/**
 * What filing a bout on orders would do for the fighter now, built exactly as fileStep files it: unpaid only while not
 * watched to its end, through the same chainFiling. Null for a grudge match, which files nothing.
 */
export function chainReelPayoff(prepared: PreparedBout, seen: ReelSeen, name: string) {
  const filing = chainFiling(prepared.played, prepared.unpaid && !seen.watched, new Date().toISOString(), seen);
  const forecast = filing?.receipt ? careerStore.forecastResult(filing.receipt, filing.source, filing.options) : null;
  return filing && forecastPayoff(name, forecast, filing.personnel && previewSealStep(filing.personnel));
}

/**
 * The Watch reel's payoff beat: at its last beat, what filing its bout would do for the fighter, from the same filing's
 * forecast (it files when the reel closes, so Take over stays open). Never written; a preview that fails shows none.
 */
function useChainPayoff(reel: Reel | null, bout: () => PreparedBout | null, verdict: () => ReelSeen, names: (catalogId: string) => string) {
  const [worked, setWorked] = useState<{ reel: Reel; payoff: Payoff | null } | null>(null);
  const beat = (index: number) => {
    const prepared = bout();
    if (!reel || !prepared || index < reel.beats.length - 1 || worked?.reel === reel) return;
    try { setWorked({ reel, payoff: chainReelPayoff(prepared, verdict(), names(reel.ids[0])) }); } catch (error) { softFailure("ladder-chain-payoff", error); }
  };
  return { beat, shown: worked?.reel === reel ? worked.payoff : null };
}

/**
 * `isCurrent`: a scheduled step may write only while its run is still the saved one (ladder-run.ts fieldRunIsCurrent),
 * so a step never files over a run the save has since replaced. `now`: the clock a Watch reel's seconds are measured
 * by, in milliseconds (the page's; a test passes its own).
 */
export function useAutoContinue({ run, best, save, table, names, isCurrent = () => true, now = () => Date.now() }: {
  run: FieldRun | null; best: FieldBest; save: (next: FieldRun | null) => void;
  table: (run: FieldRun) => NonNullable<SessionTable>; names: (catalogId: string) => string;
  isCurrent?: (run: FieldRun) => boolean; now?: () => number;
}) {
  const [preference, setPreference] = useState(() => readOrdersPreference(saveStorage));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [stop, setStop] = useState<StopReason | null>(null);
  const [reel, setReel] = useState<Reel | null>(null);
  const [handBack, setHandBack] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  const pendingStep = useRef<PreparedStep | null>(null);
  /** Whether the Watch view's reel is being watched (Skip or the page hidden file it as auto-continue), and its place. */
  const [seen, place] = [useRef(reelWatch(now)), useRef(chainReelPlace())];
  const timer = useRef<number | undefined>(undefined);
  const handBackWanted = useRef(false);
  const stopHeading = useRef<HTMLHeadingElement>(null);
  /** The page's ticker: focus lands here when a Watch reel closes on its own, so it is never dropped on the page body. */
  const ticker = useRef<HTMLDivElement>(null);
  /** The run and stop the chain was last handed back at (the stop card speaks of that stop). */
  const handedBackAt = useRef<{ id: string; stop: number } | null>(null);
  /** The stop the player told the chain to carry on through (pressing Auto-continue there). */
  const ack = useRef<number | null>(null);
  /** Orders changed mid-chain while a bout plays in its reel: that bout is filed as it was, then these take over. */
  const ordersNext = useRef<StandingOrders | null>(null);
  const running = Boolean(run?.status === "active" && run.autoContinue?.on);
  const handFloor = run ? autoContinueFloor(best, run.fighterId) : 0;
  const view = preference.view;

  useEffect(() => {
    const onVisibility = () => { setVisible(document.visibilityState !== "hidden"); if (document.visibilityState === "hidden") seen.current.pageHidden(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Stop moves focus to the stop card (after the reel, if one was open, has handed focus back).
  useEffect(() => {
    if (!stop) return;
    const timer = window.setTimeout(() => stopHeading.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [stop]);

  const clearReel = () => { pendingStep.current = null; setReel(null); place.current.forget(); };
  const payoff = useChainPayoff(reel, () => pendingStep.current?.bout ?? null, () => watchOf(seen.current, reel), names);
  const resetHandBack = () => { handBackWanted.current = false; setHandBack(false); };
  const halt = (current: FieldRun, reason: StopReason) => {
    window.clearTimeout(timer.current);
    handedBackAt.current = { id: current.id, stop: current.stop };
    save(stopChain(current)); setStop(reason); resetHandBack(); clearReel(); flushCloudSync();
  };

  /** `watch`: what the player saw of the bout's reel in the Watch view (none in Brief: it files as auto-continue). */
  function fileStep({ before, next, bout }: PreparedStep, watch?: ReelSeen) {
    if (!isCurrent(before)) { clearReel(); return; }
    let finished = next.run;
    if (bout) {
      const { played } = bout;
      // A bout watched to its end is paid, whatever the Ladder's room says: it files as auto-continue-watched, never charged.
      const unpaid = bout.unpaid && !watch?.watched;
      const merit = fileChainBout(played, unpaid, {
        fileResult: (receipt, source, options) => (careerStore.get().status === "career" ? careerStore.fileResult(receipt, source, options) : null),
        recordPersonnel,
      }, new Date().toISOString(), watch);
      if (watch?.watched) finished = markBoutWatched(finished, before.stop, watchPace(watch));
      if (!unpaid) recordForgeMatch(played.session, { auto: true });
      if (next.entry) {
        const { unpaid: _wasUnpaid, ...entry } = next.entry;
        finished = { ...finished, orderLog: [...(finished.orderLog ?? []).slice(0, -1), { ...entry, merit, ...(unpaid ? { unpaid: true } : {}) }] };
      }
    }
    if (next.step.kind !== "stop") ack.current = null;
    if (ordersNext.current) { finished = withOrders(finished, ordersNext.current); ordersNext.current = null; }
    if (next.stop) halt(finished, next.stop); else save(finished);
  }

  function step(current: FieldRun) {
    if (!isCurrent(current) || document.visibilityState === "hidden") return;
    if (handBackWanted.current && nextIsFight(current)) { halt(current, "you"); return; }
    let bout: PreparedBout | null = null;
    const next = chainStep(current, { handFloor, unpaid: Boolean(current.autoContinue?.unpaid), ack: ack.current }, {
      // Only a bout that files as auto-continue (Brief view) is charged to the Ladder's room, so only Brief stops when it
      // is full; a Watch-view chain keeps going paid (a bout skipped there is charged, and pays what the room has left).
      timesheetFull: () => view === "brief" && (careerStore.timesheet("auto-continue")?.full ?? false),
      fight: (battleRun, { style, unpaid }) => {
        const played = autoBattle(battleRun, { table: table(battleRun), style, names, finishChance: finishChanceDue(battleRun, view === "watch"), finishLimit: finishSearchLimit() });
        noteFloorOffer(battleRun, played.reel);
        bout = { played, unpaid };
        const opponent = names(played.setup.opponentId);
        return { won: played.won, hpAfter: played.hpAfter, opponentHpAfter: played.opponentHpAfter, opponentId: played.setup.opponentId, merit: null, unpaid, text: played.won ? `Beat ${opponent} in ${played.rounds} rounds, ${played.hpAfter} HP left.` : `Lost to ${opponent} in round ${played.rounds}.` };
      },
    });
    const prepared: PreparedStep = { before: current, next, bout };
    if (prepared.bout && view === "watch") {
      pendingStep.current = prepared;
      place.current.start(chainReelKey(current), seen.current, pageHidden());
      setReel(prepared.bout.played.reel);
    } else fileStep(prepared);
  }

  // The loop: one step per tick while the chain runs, the tab is visible and no bout is playing in the reel. Toggling
  // "Fight the next bout myself" schedules the step again, so the step already pending reads the switch as it now is.
  useEffect(() => {
    // The Standing Orders sheet open mid-chain holds the loop (a reel already playing plays on and files as usual).
    if (!run || !running || reel || !visible || failed || sheetOpen) return;
    timer.current = window.setTimeout(() => {
      try { step(run); } catch (error) { console.error("Corporate Ladder auto-continue", error); setFailed(true); halt(run, "you"); }
    }, STEP_MS[view]);
    return () => window.clearTimeout(timer.current);
  }, [run, running, reel, visible, failed, handBack, sheetOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (current: FieldRun, orders: StandingOrders, unpaid = false) => {
    ack.current = current.stop;
    handedBackAt.current = null;
    ordersNext.current = null;
    setStop(null); setFailed(false); resetHandBack(); clearReel();
    noteChainStarted(`${current.id}:${current.stop}`);
    save(startChain(current, orders, unpaid));
  };

  // Once the player moves the run on by hand, a stop card that asked one choice picks the chain up again, and any other
  // card (it spoke of a stop that has gone) clears.
  useEffect(() => {
    const at = handedBackAt.current;
    if (!stop || !at) return;
    const next = afterHandBack(stop, at, run);
    if (next === "keep") return;
    handedBackAt.current = null;
    if (next === "resume" && run) begin(run, run.orders ?? preference.orders);
    else setStop(null);
  }, [run?.id, run?.stop, run?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    running, view, handFloor, stop, reel, handBack, failed, stopHeading, ticker, sheetOpen,
    /** The orders in play: the running chain's own (the bar names them, and Edit opens the sheet on them), else the saved ones. */
    orders: (running && (ordersNext.current ?? run?.orders)) || preference.orders,
    /**
     * The Auto-continue button: straight on with the saved orders, the recommended ones (the default style and its
     * defaults) before any are saved. The bar names them and its Edit opens the sheet (owner-path pass #5: the first
     * press no longer opens a long form).
     */
    press() { if (run) begin(run, preference.orders); },
    editOrders() { setSheetOpen(true); },
    closeSheet() { setSheetOpen(false); },
    /** The sheet's Start: keep the orders and view for next time, and go. */
    startWith(orders: StandingOrders, nextView: OrdersView) {
      const next = { orders, view: nextView };
      writeOrdersPreference(saveStorage, next);
      setPreference(next); setSheetOpen(false);
      if (run?.status !== "active") return;
      if (!running) begin(run, orders);
      // Mid-chain the new orders take over from the next bout: a bout in its reel is filed first, as it was played.
      else if (pendingStep.current) ordersNext.current = orders;
      else save(withOrders(run, orders));
    },
    /** A new run with the same fighter, straight onto orders (the Run Report's Run it back). */
    runItBack(fresh: FieldRun) { begin(fresh, preference.orders); },
    /** Carry this run on into the chain now, on the saved orders (the Auto-continue switch after a bout). */
    beginWith(current: FieldRun) { if (current.status === "active") begin(current, preference.orders); },
    stopNow() { if (run) halt(run, "you"); },
    toggleHandBack() { handBackWanted.current = !handBackWanted.current; setHandBack(handBackWanted.current); },
    resume() { if (run) begin(run, run.orders ?? preference.orders, Boolean(run.autoContinue?.unpaid)); },
    keepGoingUnpaid() { if (run) begin(run, run.orders ?? preference.orders, true); },
    dismiss() { setStop(null); setFailed(false); },
    /** A Watch reel closed: if focus fell to the page body with it, put it on the ticker. */
    reelDone() {
      const pending = pendingStep.current;
      const watch = watchOf(seen.current, reel);
      clearReel();
      if (pending) {
        try { fileStep(pending, watch); } catch (error) { console.error("Corporate Ladder auto-continue", error); setFailed(true); halt(pending.before, "you"); }
      }
      window.requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) ticker.current?.focus({ preventScroll: true }); });
    },
    ...reelReports(seen, reel, place.current),
    /** It showed beat `index`: its last beat makes the watch verdict final, and works out the reel's payoff beat. */
    reelBeat(index: number) { reelReports(seen, reel, place.current).reelBeat(index); payoff.beat(index); },
    /** What the bout will do for the fighter (docs/decisions/gold-stars/reel-payoff.md), for the reel's finished frame. */
    payoff: payoff.shown,
    /** A watched bout is still provisional. Resume its exact board state on the mat and stop Standing Orders. */
    takeOver(eventIndex: number) {
      const pending = pendingStep.current;
      if (!pending?.bout || !isCurrent(pending.before)) return;
      const saved = takeOverSave(pending.bout.played, eventIndex);
      takeOverOnMat(pending.before, saved, table(pending.before), () => halt(pending.before, "you"));
    },
  };
}
