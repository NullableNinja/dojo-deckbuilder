// Auto-continue on the Corporate Ladder page (docs/proposals/progression-plan.md §3.3): the player's Standing Orders,
// the paced loop that plays one step at a time (app/mat/auto-continue.ts), the stop card it hands the run back with, and
// the bout the Watch view shows in the reel. The run is saved after every step and carries `autoContinue.on`, so
// leaving the app freezes the loop where it stood and opening the Ladder again resumes it from the saved run. While
// the tab is hidden the loop waits. The chain's steps are in auto-continue-steps.ts, its effects in auto-continue-hooks.ts.
import { useRef, useState } from "react";
import { careerStore } from "../career/career";
import { autoContinueFloor, type FieldBest, type FieldRun } from "../ladder/ladder-run";
import { takeOverSave, type Reel, type SessionTable } from "../ladder/ladder-bout";
import { takeOverOnMat } from "../ladder/ladder-launch";
import { chainFiling, withOrders } from "./auto-continue";
import type { ReelWatch } from "../ladder/ladder-reel-watch";
import type { chainReelPlace } from "../ladder/ladder-reel-resume.ts";
import type { ReelSeen } from "../ladder/ladder-merit-stamp";
import { reelPlannedSeconds } from "./reel-timing";
import { readOrdersPreference, writeOrdersPreference, type OrdersView, type StandingOrders, type StopReason } from "../ladder/ladder-orders";
import { forecastPayoff, previewSealStep } from "./reel-payoff";
import type { Payoff } from "../career/reel-payoff-model";
import { softFailure } from "../platform/soft-failure.ts";
import { saveStorage } from "../platform/save-store.ts";
import { chainSteps, type ChainRefs, type PreparedBout } from "./auto-continue-steps";
import { useChainLoop, useChainRefs, usePageVisible, usePickUpAfterHandBack, useStopFocus } from "./auto-continue-hooks";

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
  const refs = useChainRefs(now);
  const visible = usePageVisible(refs.seen);
  const stopHeading = useStopFocus(stop);
  /** The page's ticker: focus lands here when a Watch reel closes on its own, so it is never dropped on the page body. */
  const ticker = useRef<HTMLDivElement>(null);
  const running = Boolean(run?.status === "active" && run.autoContinue?.on);
  const handFloor = run ? autoContinueFloor(best, run.fighterId) : 0;
  const view = preference.view;
  const steps = chainSteps({ save, table, names, isCurrent, view, handFloor, refs, setStop, setReel, setHandBack, setFailed });
  const payoff = useChainPayoff(reel, () => refs.pendingStep.current?.bout ?? null, () => watchOf(refs.seen.current, reel), names);
  useChainLoop({ run, running, reel, visible, failed, handBack, sheetOpen, view, timer: refs.timer, steps, setFailed });
  usePickUpAfterHandBack({ stop, run, handedBackAt: refs.handedBackAt, orders: preference.orders, begin: steps.begin, setStop });

  const reelApi = reelControls({ reel, refs, steps, payoff, table, isCurrent, ticker, setFailed });
  return {
    running, view, handFloor, stop, reel, handBack, failed, stopHeading, ticker, sheetOpen,
    ...orderControls({ run, running, preference, refs, steps, save, setPreference, setSheetOpen, setStop, setFailed, setHandBack }),
    ...reelApi,
    /**
     * Brief or Watch from here (the lead's call on owner-path pass #6): the player's choice of view for the rest of the
     * chain, kept for next time as the sheet keeps it. A reel on screen closes as Skip closes it, so its bout files once
     * and the loop goes on in the new view.
     */
    viewFromHere(nextView: OrdersView) {
      if (nextView === preference.view) return;
      const next = { ...preference, view: nextView };
      writeOrdersPreference(saveStorage, next);
      setPreference(next);
      if (reel) reelApi.reelDone();
    },
  };
}

type Steps = ReturnType<typeof chainSteps>;
type Preference = { orders: StandingOrders; view: OrdersView };

/** The orders bar, the sheet and the stop card: start, edit, stop, hand back and carry on. */
function orderControls({ run, running, preference, refs, steps, save, setPreference, setSheetOpen, setStop, setFailed, setHandBack }: {
  run: FieldRun | null; running: boolean; preference: Preference; refs: ChainRefs; steps: Steps; save: (next: FieldRun | null) => void;
  setPreference: (next: Preference) => void; setSheetOpen: (open: boolean) => void; setStop: (stop: StopReason | null) => void;
  setFailed: (failed: boolean) => void; setHandBack: (handBack: boolean) => void;
}) {
  const { pendingStep, handBackWanted, ordersNext } = refs;
  const { begin, halt } = steps;
  return {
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
  };
}

/** The Watch reel: what it reports as it plays, its payoff beat, closing it (which files its bout) and Take over. */
function reelControls({ reel, refs, steps, payoff, table, isCurrent, ticker, setFailed }: {
  reel: Reel | null; refs: ChainRefs; steps: Steps; payoff: ReturnType<typeof useChainPayoff>;
  table: (run: FieldRun) => NonNullable<SessionTable>; isCurrent: (run: FieldRun) => boolean;
  ticker: { current: HTMLDivElement | null }; setFailed: (failed: boolean) => void;
}) {
  const { pendingStep, seen, place } = refs;
  const { clearReel, fileStep, halt } = steps;
  return {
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
