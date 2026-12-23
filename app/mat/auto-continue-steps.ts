// The steps of the Corporate Ladder's auto-continue chain, for useAutoContinue (app/mat/use-auto-continue.ts): play the
// next step on orders, file a bout (now in Brief, when its reel closes in Watch), stop and hand the run back, start.
// Built afresh on every render from that render's run, refs and setters, as the hook's own closures were.
import type { MutableRefObject } from "react";
import { careerStore } from "../career/career";
import { recordPersonnel } from "../career/personnel";
import { recordForgeMatch } from "../forge/forge-ledger-record";
import type { FieldRun } from "../ladder/ladder-run";
import { autoBattle, type AutoBout, type Reel, type SessionTable } from "../ladder/ladder-bout";
import { chainReelKey, type chainReelPlace } from "../ladder/ladder-reel-resume.ts";
import type { ReelWatch } from "../ladder/ladder-reel-watch";
import { watchPace, type ReelSeen } from "../ladder/ladder-merit-stamp";
import type { OrdersView, StandingOrders, StopReason } from "../ladder/ladder-orders";
import { finishChanceDue, finishSearchLimit, noteChainStarted, noteFloorOffer } from "../ladder/ladder-finish-it";
import { chainStep, fileChainBout, markBoutWatched, nextIsFight, startChain, stopChain, withOrders } from "./auto-continue";
// A chain that stops hands back: it sends what it filed to the cloud now, not after the sync debounce (sync-schedule.ts).
import { flushCloudSync } from "../platform/cloud-runtime";

const pageHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

// In Watch, a bout is filed only when its reel closes: until then the player may take it over (docs/auto-play.md §4).
export type PreparedBout = { played: AutoBout; unpaid: boolean };
export type PreparedStep = { before: FieldRun; next: ReturnType<typeof chainStep>; bout: PreparedBout | null };

/** What the chain keeps between renders. */
export type ChainRefs = {
  pendingStep: MutableRefObject<PreparedStep | null>;
  /** Whether the Watch view's reel is being watched (Skip or the page hidden file it as auto-continue), and its place. */
  seen: MutableRefObject<ReelWatch>;
  place: MutableRefObject<ReturnType<typeof chainReelPlace>>;
  timer: MutableRefObject<number | undefined>;
  handBackWanted: MutableRefObject<boolean>;
  /** The run and stop the chain was last handed back at (the stop card speaks of that stop). */
  handedBackAt: MutableRefObject<{ id: string; stop: number } | null>;
  /** The stop the player told the chain to carry on through (pressing Auto-continue there). */
  ack: MutableRefObject<number | null>;
  /** Orders changed mid-chain while a bout plays in its reel: that bout is filed as it was, then these take over. */
  ordersNext: MutableRefObject<StandingOrders | null>;
};

export type ChainDeps = {
  save: (next: FieldRun | null) => void;
  table: (run: FieldRun) => NonNullable<SessionTable>;
  names: (catalogId: string) => string;
  isCurrent: (run: FieldRun) => boolean;
  view: OrdersView;
  handFloor: number;
  refs: ChainRefs;
  setStop: (stop: StopReason | null) => void;
  setReel: (reel: Reel | null) => void;
  setHandBack: (handBack: boolean) => void;
  setFailed: (failed: boolean) => void;
};

export function chainSteps({ save, table, names, isCurrent, view, handFloor, refs, setStop, setReel, setHandBack, setFailed }: ChainDeps) {
  const { pendingStep, seen, place, timer, handBackWanted, handedBackAt, ack, ordersNext } = refs;
  const clearReel = () => { pendingStep.current = null; setReel(null); place.current.forget(); };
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
    if (bout) finished = fileBout(bout, before, next, finished, watch);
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

  const begin = (current: FieldRun, orders: StandingOrders, unpaid = false) => {
    ack.current = current.stop;
    handedBackAt.current = null;
    ordersNext.current = null;
    setStop(null); setFailed(false); resetHandBack(); clearReel();
    noteChainStarted(`${current.id}:${current.stop}`);
    save(startChain(current, orders, unpaid));
  };

  return { clearReel, resetHandBack, halt, fileStep, step, begin };
}

/** Files a played bout on the career and writes its Merit into the run's order log; returns the run as filed. */
function fileBout({ played, unpaid: roomUnpaid }: PreparedBout, before: FieldRun, next: PreparedStep["next"], run: FieldRun, watch?: ReelSeen) {
  let finished = run;
  // A bout watched to its end is paid, whatever the Ladder's room says: it files as auto-continue-watched, never charged.
  const unpaid = roomUnpaid && !watch?.watched;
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
  return finished;
}
