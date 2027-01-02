// Auto-continue on the Story board (owner, Dec 21: "Story Auto rolls into the next fight on its own, the same way the
// Ladder's auto-continue does"). The Autopilot's fourth mode is Auto-path that also fights routine bouts on Auto, shown
// as the Ringside reel (Watch) or only as its result (Brief), and filed through the board's one door for a bout the
// computer played (story-play.tsx fileAuto: the Auto rate, as Watch pays today). It stops where Autopilot already stops,
// for a story choice, a scene, a tier-up or the end of the case, and also for an elite or a boss, by bout kind. The
// dock carries the Ladder's controls: Watch or Brief, "Stop after this fight", and the run's Merit so far.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { radioArrowKeys } from "../ui/radio-keys";
import type { FightView } from "./story-prefs";
import type { Decision, RunAction } from "./story-view.ts";
import "./story-auto-continue.css";
import { formatAmount } from "../ui/amount.ts";
import { AUTOPILOT_PRESETS, fightsKindOnAuto } from "../../engine/story/autopilot-presets.mjs";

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
  // A phone on its side shows "Stop after" in the Watch reel's one row (story-auto-continue.css); the name stays whole.
  return <button type="button" className="saga-ghost saga-continue-stop" aria-pressed={on} aria-label="Stop after this fight" onClick={() => stopAfter.set(!on)}>
    Stop after<span className="saga-continue-stop-rest"> this fight</span>
  </button>;
}

/** The Watch reel's pay note behind a ghost button (lead, #671): the reel's trailing row stays one row of controls and
 *  its fighters keep their room; a tap shows the note under them. */
export function PayNote({ words }: { words: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <>
    <button type="button" className="saga-ghost saga-pay-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>About pay</button>
    <p id={id} className="saga-note" hidden={!open}>{words}</p>
  </>;
}

/**
 * Whether Auto-continue fights this bout on this preset (content/story/autopilot-presets.json `fights`): the routine
 * kinds, a fight and a carbon copy, and on Push an elite too. Listed rather than excluded, so a kind added later waits for
 * the player until a preset lists it. A boss always stops the chain.
 */
export const fightsOnAuto = (bout: Pick<Bout, "kind">, preset: string = AUTOPILOT_PRESETS.default) => fightsKindOnAuto(preset, bout.kind);

/** The Merit the run's filed bouts have paid so far, whoever fought them. */
export const runMerit = (actions: readonly RunAction[]) =>
  actions.reduce((sum, action) => sum + (action.type === "boutResult" ? Math.max(0, Number((action.pay as { merit?: number } | undefined)?.merit) || 0) : 0), 0);

/**
 * Plays the chain's part at a bout. `ready`: nothing else holds the board (a sheet, a hop, a hold on the Autopilot, the
 * pop-up). `onMat`: the bout is held on the mat (taken over and left there), so its sheet offers Resume and Hand back
 * instead. `step`: how many actions the run has, so each bout is launched once and its filing is seen. `fight` launches
 * the bout in `view` and calls `failed` if it could not; the board files it when it returns. `onStop`: "Stop after this
 * fight" was pressed and the fight is filed, so the Autopilot steps back to Auto-path, before anything else launches.
 */
export function useStoryAutoContinue({ on, preset, view, decision, ready, onMat, step, fight, onStop }: {
  on: boolean; preset?: string; view: FightView; decision: Decision; ready: boolean; onMat: boolean; step: number;
  fight: (bout: Bout, view: FightView, failed: () => void) => void; onStop: () => void;
}) {
  const launchedAt = useRef<number | null>(null);
  /** The step whose launch failed: that bout goes back to its sheet; the chain carries on from the next one. */
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const takes = on && decision.kind === "bout" && fightsOnAuto(decision.bout, preset) && !onMat && failedAt !== step;
  useEffect(() => {
    if (launchedAt.current !== null && launchedAt.current !== step) {
      launchedAt.current = null;
      // The fight was filed: "Stop after this fight" is honoured before the next bout can launch.
      if (stopAfter.get()) { stopAfter.set(false); onStop(); return; }
    }
    if (!takes || !ready || launchedAt.current === step || decision.kind !== "bout") return;
    // A stop pressed after the fight was filed (Ringside files at the reel's end and holds the board on the result) is
    // honoured here, before the next bout launches.
    if (stopAfter.get()) { stopAfter.set(false); onStop(); return; }
    launchedAt.current = step;
    const at = step;
    fight(decision.bout, view, () => { if (launchedAt.current === at) launchedAt.current = null; setFailedAt(at); });
  }, [takes, ready, step]); // eslint-disable-line react-hooks/exhaustive-deps -- one launch per bout
  useEffect(() => { if (!on) stopAfter.set(false); }, [on]);
  return { takesBout: takes };
}

/**
 * Where Auto-continue stops: Careful, Steady or Push (lead, Jan 2; content/story/autopilot-presets.json), as the Watch
 * and Brief radios are drawn. Each preset's line is its tooltip, and the Autopilot's cue says it (announced) while Auto runs.
 */
function PresetRadios({ preset, onPreset }: { preset: string; onPreset: (id: string) => void }) {
  return <div className="saga-continue-views saga-continue-presets" role="radiogroup" aria-label="Where Auto stops" onKeyDown={radioArrowKeys}>
    {AUTOPILOT_PRESETS.list.map((entry: { id: string; label: string; line: string }) => <button key={entry.id} type="button" role="radio" aria-checked={preset === entry.id} tabIndex={preset === entry.id ? 0 : -1}
      title={entry.line} className={`saga-continue-view${preset === entry.id ? " is-on" : ""}`} onClick={() => onPreset(entry.id)}>{entry.label}</button>)}
  </div>;
}

const VIEWS: { view: FightView; label: string }[] = [{ view: "watch", label: "Watch" }, { view: "brief", label: "Brief" }];

/** The dock's Auto-continue controls: how each fight shows, "Stop after this fight", and the run's Merit so far. */
/**
 * Auto-continue's options: how each fight shows, Stop after this fight, and the opt-in "Auto answers events too" (lead,
 * Dec 22: off by default, the owner plays on Auto to follow the story; on, Auto answers routine events, engine/story/sim.mjs
 * routineEvent).
 */
export function AutoContinueBar({ view, onView, merit, events, onEvents, preset = AUTOPILOT_PRESETS.default, onPreset }: {
  view: FightView; onView: (view: FightView) => void; merit: number; events: boolean; onEvents: (on: boolean) => void; preset?: string; onPreset?: (id: string) => void;
}) {
  return <div className="saga-continue" role="group" aria-label="Auto-continue">
    {onPreset && <PresetRadios preset={preset} onPreset={onPreset} />}
    <div className="saga-continue-views" role="radiogroup" aria-label="Show each fight" onKeyDown={radioArrowKeys}>
      {VIEWS.map((entry) => <button key={entry.view} type="button" role="radio" aria-checked={view === entry.view} tabIndex={view === entry.view ? 0 : -1}
        className={`saga-continue-view${view === entry.view ? " is-on" : ""}`} onClick={() => onView(entry.view)}>{entry.label}</button>)}
    </div>
    <StopAfterToggle />
    <button type="button" className="saga-ghost saga-continue-events" aria-pressed={events} onClick={() => onEvents(!events)}>Auto answers events too</button>
    <p className="saga-continue-total"><b>+{formatAmount(merit)} Merit</b> this run</p>
  </div>;
}
