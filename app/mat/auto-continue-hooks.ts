// The effects behind useAutoContinue (app/mat/use-auto-continue.ts), in the order it calls them: the chain's refs, the
// page's visibility (the loop waits while the tab is hidden), focus on the stop card, the paced loop itself, and the
// stop card picking the chain up again once the player moves the run on by hand.
import { useEffect, useRef, useState } from "react";
import type { FieldRun } from "../ladder/ladder-run";
import type { Reel } from "../ladder/ladder-bout";
import { chainReelPlace } from "../ladder/ladder-reel-resume.ts";
import { reelWatch, type ReelWatch } from "../ladder/ladder-reel-watch";
import { afterHandBack, type OrdersView, type StandingOrders, type StopReason } from "../ladder/ladder-orders";
import type { ChainRefs, chainSteps } from "./auto-continue-steps";

/** Milliseconds between steps: Watch leaves time to follow the token; Brief just files. */
const STEP_MS: Record<OrdersView, number> = { watch: 700, brief: 160 };

type Steps = ReturnType<typeof chainSteps>;

/** `now`: the clock a Watch reel's seconds are measured by. */
export function useChainRefs(now: () => number): ChainRefs {
  const pendingStep = useRef<ChainRefs["pendingStep"]["current"]>(null);
  const [seen, place] = [useRef(reelWatch(now)), useRef(chainReelPlace())];
  const timer = useRef<number | undefined>(undefined);
  const handBackWanted = useRef(false);
  const handedBackAt = useRef<{ id: string; stop: number } | null>(null);
  const ack = useRef<number | null>(null);
  const ordersNext = useRef<StandingOrders | null>(null);
  return { pendingStep, seen, place, timer, handBackWanted, handedBackAt, ack, ordersNext };
}

/** Whether the page is on screen; hiding it also tells the Watch reel it is no longer being watched. */
export function usePageVisible(seen: { current: ReelWatch }) {
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  useEffect(() => {
    const onVisibility = () => { setVisible(document.visibilityState !== "hidden"); if (document.visibilityState === "hidden") seen.current.pageHidden(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  return visible;
}

/** Stop moves focus to the stop card (after the reel, if one was open, has handed focus back). */
export function useStopFocus(stop: StopReason | null) {
  const stopHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!stop) return;
    const timer = window.setTimeout(() => stopHeading.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [stop]);
  return stopHeading;
}

/**
 * The loop: one step per tick while the chain runs, the tab is visible and no bout is playing in the reel. Toggling
 * "Fight the next bout myself" schedules the step again, so the step already pending reads the switch as it now is.
 */
export function useChainLoop({ run, running, reel, visible, failed, handBack, sheetOpen, view, timer, steps, setFailed }: {
  run: FieldRun | null; running: boolean; reel: Reel | null; visible: boolean; failed: boolean; handBack: boolean; sheetOpen: boolean;
  view: OrdersView; timer: ChainRefs["timer"]; steps: Steps; setFailed: (failed: boolean) => void;
}) {
  const { step, halt } = steps;
  useEffect(() => {
    // The Standing Orders sheet open mid-chain holds the loop (a reel already playing plays on and files as usual).
    if (!run || !running || reel || !visible || failed || sheetOpen) return;
    timer.current = window.setTimeout(() => {
      try { step(run); } catch (error) { console.error("Corporate Ladder auto-continue", error); setFailed(true); halt(run, "you"); }
    }, STEP_MS[view]);
    return () => window.clearTimeout(timer.current);
    // `view`: Brief or Watch from here restarts a waiting step in the view just chosen.
  }, [run, running, reel, visible, failed, handBack, sheetOpen, view]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Once the player moves the run on by hand, a stop card that asked one choice picks the chain up again, and any other
 * card (it spoke of a stop that has gone) clears.
 */
export function usePickUpAfterHandBack({ stop, run, handedBackAt, orders, begin, setStop }: {
  stop: StopReason | null; run: FieldRun | null; handedBackAt: ChainRefs["handedBackAt"]; orders: StandingOrders;
  begin: Steps["begin"]; setStop: (stop: StopReason | null) => void;
}) {
  useEffect(() => {
    const at = handedBackAt.current;
    if (!stop || !at) return;
    const next = afterHandBack(stop, at, run);
    if (next === "keep") return;
    handedBackAt.current = null;
    if (next === "resume" && run) begin(run, run.orders ?? orders);
    else setStop(null);
  }, [run?.id, run?.stop, run?.status]); // eslint-disable-line react-hooks/exhaustive-deps
}
