// Auto-continue on the Story board (owner, Dec 21: "Story Auto rolls into the next fight on its own, the same way the
// Ladder's auto-continue does"). The Autopilot's fourth mode is Auto-path that also fights routine bouts on Auto, shown
// as the Ringside reel (Watch) or only as its result (Brief), and filed through the board's one door for a bout the
// computer played (story-play.tsx fileAuto: the Auto rate, as Watch pays today). It stops where Autopilot already stops,
// for a story choice, a scene, a level-up or the end of the case, and also for an elite or a boss, by bout kind. The
// dock carries the Ladder's controls: Watch or Brief, "Stop after this fight", and the run's Merit so far.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { radioArrowKeys } from "../ui/radio-keys";
import type { FightView } from "./story-prefs";
import type { Decision, RunAction } from "./story-view.ts";
import "./story-auto-continue.css";

type Bout = Extract<Decision, { kind: "bout" }>["bout"];

/**
 * "Stop after this fight", for this visit: one value that both the dock and the Watch reel (which is modal and covers the
 * dock while a fight plays) show and change.
 */
const stopAfter = (() => {
  let on = false;
  const listeners = new Set<() => void>();
  return {
    get: () => on,
    set(next: boolean) { on = next; listeners.forEach((listener) => listener()); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
})();

/** The "Stop after this fight" toggle: in the dock between fights, and in the Watch reel's ticker during one. */
export function StopAfterToggle() {
  const on = useSyncExternalStore(stopAfter.subscribe, stopAfter.get, stopAfter.get);
  return <button type="button" className="saga-ghost saga-continue-stop" aria-pressed={on} onClick={() => stopAfter.set(!on)}>Stop after this fight</button>;
}

/** Whether Auto-continue fights a bout: a routine one. An elite or the boss stops it for the player. */
export const fightsOnAuto = (bout: Pick<Bout, "kind">) => bout.kind !== "elite" && bout.kind !== "boss";

/** The Merit the run's filed bouts have paid so far, whoever fought them. */
export const runMerit = (actions: readonly RunAction[]) =>
  actions.reduce((sum, action) => sum + (action.type === "boutResult" ? Math.max(0, Number((action.pay as { merit?: number } | undefined)?.merit) || 0) : 0), 0);

/**
 * Plays the chain's part at a bout. `ready`: nothing else holds the board (a sheet, a hop, a hold on the Autopilot, the
 * pop-up). `step`: how many actions the run has, so each bout is launched once and its filing is seen. `fight`
 * launches the bout in `view`; the board files it when it returns. `onStop`: "Stop after this fight" was pressed and
 * the fight is filed, so the Autopilot steps back to Auto-path.
 */
export function useStoryAutoContinue({ on, view, decision, ready, step, fight, onStop }: {
  on: boolean; view: FightView; decision: Decision; ready: boolean; step: number;
  fight: (bout: Bout, view: FightView) => void; onStop: () => void;
}) {
  const takes = on && decision.kind === "bout" && fightsOnAuto(decision.bout);
  const launchedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!takes || !ready || launchedAt.current === step || decision.kind !== "bout") return;
    launchedAt.current = step;
    fight(decision.bout, view);
  }, [takes, ready, step]); // eslint-disable-line react-hooks/exhaustive-deps -- one launch per bout
  useEffect(() => {
    if (launchedAt.current === null || launchedAt.current === step) return;
    launchedAt.current = null;
    if (stopAfter.get()) { stopAfter.set(false); onStop(); }
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps -- a filed fight moves the run on
  useEffect(() => { if (!on) stopAfter.set(false); }, [on]);
  return { takesBout: takes };
}

const VIEWS: { view: FightView; label: string }[] = [{ view: "watch", label: "Watch" }, { view: "brief", label: "Brief" }];

/** The dock's Auto-continue controls: how each fight shows, "Stop after this fight", and the run's Merit so far. */
export function AutoContinueBar({ view, onView, merit }: { view: FightView; onView: (view: FightView) => void; merit: number }) {
  return <div className="saga-continue" role="group" aria-label="Auto-continue">
    <div className="saga-continue-views" role="radiogroup" aria-label="Show each fight" onKeyDown={radioArrowKeys}>
      {VIEWS.map((entry) => <button key={entry.view} type="button" role="radio" aria-checked={view === entry.view} tabIndex={view === entry.view ? 0 : -1}
        className={`saga-continue-view${view === entry.view ? " is-on" : ""}`} onClick={() => onView(entry.view)}>{entry.label}</button>)}
    </div>
    <StopAfterToggle />
    <p className="saga-continue-total"><b>+{merit.toLocaleString("en-US")} Merit</b> this run</p>
  </div>;
}
