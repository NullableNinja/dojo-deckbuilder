// Autopilot (framework §7; owner, Dec 12: the Auto-roll and Auto-steer boxes were only on screen for half a second at a
// time while auto-play rolled). One control, always in the dock while a run is on the board, never mounted or
// unmounted by a roll: Off, Auto-roll (roll until something matters), Auto-path (choose the die too) or Auto-continue
// (fight routine bouts on Auto too; story-auto-continue.ts). Four native radio buttons, so arrow keys and screen readers work as for any choice; each is a 44px target. While a finger is down on
// it, or the keyboard focus is in it, auto-play waits (onHold), so it can be changed calmly mid-run.
import { useId } from "react";
import { CampaignControlStatus } from "../ui/campaign-control-status.tsx";

export type AutopilotMode = "off" | "roll" | "steer" | "continue";
export const autopilotMode = ({ roll, steer, fight = false }: { roll: boolean; steer: boolean; fight?: boolean }): AutopilotMode => (!roll ? "off" : !steer ? "roll" : fight ? "continue" : "steer");
export const autopilotPrefs = (mode: AutopilotMode) => ({ roll: mode !== "off", steer: mode === "steer" || mode === "continue", fight: mode === "continue" });

// UX-14: words that cannot be mistaken for the dice tray's one-time "Roll dice" right under them.
const MODES: { mode: AutopilotMode; label: string }[] = [{ mode: "off", label: "Off" }, { mode: "roll", label: "Auto-roll" }, { mode: "steer", label: "Auto-path" }, { mode: "continue", label: "Auto-continue" }];
const RUNNING: Record<Exclude<AutopilotMode, "off">, string> = {
  roll: "Rolling. You choose which die to keep.",
  steer: "Rolling and choosing a landing. You choose at crossroads.",
  // Auto plays the game, you read the story (lead, Dec 22): picks, shops, crossroads and routine bouts are Auto's.
  continue: "Auto plays the board, picks, routine bouts and a Spare Uniform after a knockdown. You read the scenes, answer events, and start each elite and boss fight.",
};

export function Autopilot({ mode, running, waitsFor, continueLine, onChange, onHold }: {
  mode: AutopilotMode;
  /** Auto-play is moving the run now (the line under the control says so). */
  running: boolean;
  waitsFor?: string;
  /** What Auto-continue does on the chosen preset, said while it runs (content/story/autopilot-presets.json `line`). */
  continueLine?: string;
  onChange: (mode: AutopilotMode) => void;
  /** True while a finger or the focus is on the control: auto-play holds its next move. */
  onHold: (held: boolean) => void;
}) {
  const name = useId();
  const next = mode === "off" ? "Roll and choose each move."
    : running ? (mode === "continue" && continueLine ? continueLine : RUNNING[mode])
    : waitsFor ?? "Waiting for your next decision.";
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
    <CampaignControlStatus className="saga-autopilot-cue" owner={mode !== "off" && running ? "autopilot" : "player"} next={next} announce />
  </fieldset>;
}
