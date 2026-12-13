// Autopilot (framework §7; owner, Dec 12: the Auto-roll and Auto-steer boxes were only on screen for half a second at a
// time while auto-play rolled). One control, always in the dock while a run is on the board, never mounted or
// unmounted by a roll: Off, Auto-roll (roll until something matters) or Auto-path (choose the route too). Three native
// radio buttons, so arrow keys and screen readers work as for any choice; each is a 44px target. While a finger is down on
// it, or the keyboard focus is in it, auto-play waits (onHold), so it can be changed calmly mid-run.
import { useId } from "react";

export type AutopilotMode = "off" | "roll" | "steer";
export const autopilotMode = ({ roll, steer }: { roll: boolean; steer: boolean }): AutopilotMode => (!roll ? "off" : steer ? "steer" : "roll");
export const autopilotPrefs = (mode: AutopilotMode) => ({ roll: mode !== "off", steer: mode === "steer" });

// UX-14: words that cannot be mistaken for the dice tray's one-time "Roll dice" right under them.
const MODES: { mode: AutopilotMode; label: string }[] = [{ mode: "off", label: "Off" }, { mode: "roll", label: "Auto-roll" }, { mode: "steer", label: "Auto-path" }];

export function Autopilot({ mode, running, onChange, onHold }: {
  mode: AutopilotMode;
  /** Auto-play is moving the run now (the line under the control says so). */
  running: boolean;
  onChange: (mode: AutopilotMode) => void;
  /** True while a finger or the focus is on the control: auto-play holds its next move. */
  onHold: (held: boolean) => void;
}) {
  const name = useId();
  return <fieldset className={`saga-autopilot${running ? " is-running" : ""}`} onPointerDown={() => onHold(true)} onPointerUp={() => onHold(false)} onPointerCancel={() => onHold(false)}
    // Keyboard focus holds auto-play while the player picks; a tap's focus does not (it would stall the run it started).
    onFocus={(event) => onHold((event.target as HTMLElement).matches(":focus-visible"))} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onHold(false); }}>
    <legend>Autopilot</legend>
    <div className="saga-autopilot-modes">
      {MODES.map((entry) => <label key={entry.mode} className={`saga-autopilot-mode${mode === entry.mode ? " is-on" : ""}`}>
        <input type="radio" name={name} value={entry.mode} checked={mode === entry.mode} onChange={() => onChange(entry.mode)} />
        <span>{entry.label}</span>
      </label>)}
    </div>
    <p className="saga-autopilot-cue">Auto-path also chooses your route. Both pause for decisions.</p>
    <p className="saga-autopilot-note" aria-live="polite">{mode === "off" ? "You roll and choose every move." : running ? (mode === "steer" ? "Rolling and choosing the path until something matters." : "Rolling until something matters.") : "Waits for you at anything that matters."}</p>
  </fieldset>;
}
