// The Auto-continue switch for a bout the player auto-battles from the stop (owner, Dec 12: "I can literally never
// click on the auto continue"). A standing switch, never greyed out while the bout plays: on, the run carries straight
// on into the chain when the bout ends (app/mat/auto-continue.ts afterAutoBattle), with no report gate.
import { useRef, useState } from "react";
import { afterAutoBattle } from "../mat/auto-continue";
import type { FieldRun } from "./ladder-run";

type Outcome = "advanced" | "spare" | "over" | "lost";

/** The switch's state, the bout it waits on, and the hand-back that starts the chain (`begin`) or leaves the report. */
export function useChainAfter(begin: (run: FieldRun) => void, dropReport: () => void) {
  const [on, setOn] = useState(false);
  const live = useRef(false);
  const bout = useRef<{ run: FieldRun; outcome: Outcome } | null>(null);
  return {
    on,
    toggle() { live.current = !live.current; setOn(live.current); },
    /** Remember the bout just filed; true when it hands straight on (no reel to wait for). */
    filed(run: FieldRun, outcome: Outcome, watched: boolean) { bout.current = { run, outcome }; return !watched && this.handBack(); },
    /** The hand-back point (the reel closed, or no reel): start the chain when the switch is on. */
    handBack() {
      const after = bout.current;
      if (!after || afterAutoBattle(after.run, live.current, after.outcome) !== "chain") return false;
      dropReport(); begin(after.run); return true;
    },
    run: () => bout.current?.run ?? null,
  };
}

/** The reel's switch, or why the floor is closed to auto-continue. */
export function ChainAfterSwitch({ on, onToggle, closed }: { on: boolean; onToggle: () => void; closed: string | null }) {
  if (closed) return <div className="field-chain-after"><small>{closed}</small></div>;
  return <div className="field-chain-after">
    <button type="button" className="button ghost" aria-pressed={on} onClick={onToggle}>{on ? "Auto-continue: on" : "Auto-continue after this bout"}</button>
    <small aria-live="polite">{on ? "Starts after this bout. The report waits in the log." : "Off: you will see the report."}</small>
  </div>;
}
