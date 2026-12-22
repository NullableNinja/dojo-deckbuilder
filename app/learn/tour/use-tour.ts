// A spotlight tour on a React surface: one TourRunner (app/learn/tour/tour-runner.ts) for the surface's lifetime, the step to
// show for the current facts, and the controls the overlay needs. The surface hands in its facts; the overlay
// (app/learn/tour/spotlight-overlay.tsx) gets the view. Neither knows about the other.
import { useEffect, useRef, useState } from "react";
import { TourRunner, type TourView } from "./tour-runner.ts";
import { guideFor, type Facts, type Tour, type TourGuide } from "./tour-script.ts";
import type { TourStatus } from "./tour-progress.ts";
import { playFoley } from "../../ui/paper-foley";

export type TourControls = {
  view: TourView;
  /** This run's guide (the tour's guides take turns, one per run). */
  guide: TourGuide;
  /** The run is going (not paused, not over): a surface may change its layout while it is (the Forge's One page). */
  running: boolean;
  next: () => void;
  pause: () => void;
  resume: () => void;
  skip: () => void;
  finish: () => void;
};

const OFF: TourView = { status: "ended" };
const viewKey = (view: TourView) => `${view.status}:${"step" in view ? view.step?.id ?? "" : ""}`;

/**
 * `active`: the surface may run this tour (Orientation Day's mat, the Forge); the run itself starts only when the tour's
 * saved entry says it is in progress. `run`: the run's number; a new one (Show me how pressed while the surface is open)
 * starts a fresh run from the saved entry. `facts` may be read from whether the run is going, for a surface whose layout
 * depends on it. `done`: the surface has finished (the match is over), which completes it. `fold`: explain steps read as
 * the next do step's lead-in (TourRunner), for a surface that shows the coach strip.
 */
export function useTour({ tour, active, run = 0, facts: factsOf, done, fold = false, onEnd }: { tour: Tour; active: boolean; run?: number; facts: Facts | null | ((running: boolean) => Facts | null); done: boolean; fold?: boolean; onEnd?: (status: TourStatus) => void }): TourControls {
  const made = useRef<{ key: string; runner: TourRunner | null; ended: boolean } | null>(null);
  const runKey = `${active}:${run}`;
  if (made.current?.key !== runKey) made.current = { key: runKey, runner: active ? new TourRunner(tour, undefined, { fold }) : null, ended: false };
  const current = made.current;
  const runner = current.runner;
  const running = runner?.status === "running";
  const facts = typeof factsOf === "function" ? factsOf(running) : factsOf;
  const [, setVersion] = useState(0);
  const refresh = () => setVersion((value) => value + 1);
  const view = runner && facts ? runner.view(facts, done) : OFF;
  const key = `${runKey}|${viewKey(view)}`;
  const reportEnd = () => {
    if (runner?.outcome && !current.ended) { current.ended = true; onEnd?.(runner.outcome); }
  };
  useEffect(() => {
    if (!runner || !facts) return;
    if (runner.settle(facts, done)) refresh();
    reportEnd();
  }, [key, done]); // eslint-disable-line react-hooks/exhaustive-deps
  // A new step is a small paper tick (Paper Foley's own cue; sound is never the only signal).
  const stepId = view.status === "running" ? view.step.id : null;
  useEffect(() => { if (stepId) playFoley("tick"); }, [stepId]);
  const act = (action: (current: TourRunner) => void) => () => {
    if (!runner || !facts) return;
    action(runner);
    refresh();
    reportEnd();
  };
  return {
    view,
    guide: runner?.guide ?? guideFor(tour, 1),
    running,
    next: act((current) => current.next(facts!, done)),
    pause: act((current) => current.pause()),
    resume: act((current) => current.resume()),
    skip: act((current) => current.skip()),
    finish: act((current) => current.finish()),
  };
}
