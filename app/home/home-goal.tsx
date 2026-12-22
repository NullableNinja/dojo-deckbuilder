// The one goal always in view on Home (x-factor proposal 5): under the Merit strip, one 44px row with a brass bar and the
// nearest real reward ("40 Merit to your next Gold Star · about 1 win"); a tap goes there, and "What's ahead" opens the next few
// in order. Hidden until Orientation is done, so a new player's first screen stays "Fight the Dummy" (W1-06). The goal
// itself is app/home/next-goal.ts; Screens owns where this sits.
import { useState } from "react";
import { useCareer } from "../career/use-career";
import { needsOrientation } from "../learn/orientation-launch";
import { saveKey, tryWrite, visitStorage } from "../platform/save-store";
import { serializeRoute } from "../shell/routing";
import { FileSheet } from "../ui/file-sheet";
import { goalsAhead, type HomeGoal } from "./next-goal";
import "./home-goal.css";

/** Taps on the goal line this visit: the measure of proposal 5, read in a debug panel, never sent anywhere. */
const TAPS_KEY = saveKey("home-goal-taps");
function countTap() {
  let taps = 0;
  try { taps = Number(visitStorage.getItem(TAPS_KEY)) || 0; } catch { /* storage blocked: this tap starts the count */ }
  tryWrite(visitStorage, TAPS_KEY, String(taps + 1));
}

function GoalBar({ goal }: { goal: HomeGoal }) {
  return <span className="next-goal-bar" aria-hidden="true"><i style={{ width: `${Math.round(goal.fraction * 100)}%` }} /></span>;
}

export function NextGoal() {
  const { state } = useCareer();
  const [ahead, setAhead] = useState(false);
  if (needsOrientation()) return null;
  const goals = goalsAhead(state);
  const goal = goals[0];
  if (!goal) return null;
  return <div className="next-goal">
    <a className="next-goal-line" href={serializeRoute(goal.route)} onClick={countTap}>
      <GoalBar goal={goal} />
      <span className="next-goal-words"><b>{goal.label}</b>{goal.detail && <small> · {goal.detail}</small>}</span>
    </a>
    {goals.length > 1 && <button type="button" className="next-goal-ahead" aria-haspopup="dialog" onClick={() => setAhead(true)}>What's ahead</button>}
    <FileSheet open={ahead} onClose={() => setAhead(false)} eyebrow="Your next rewards" title="What's ahead">
      <ol className="next-goal-list">{goals.map((entry) => <li key={entry.id}>
        <a href={serializeRoute(entry.route)} onClick={() => setAhead(false)}><GoalBar goal={entry} /><b>{entry.label}</b>{entry.detail && <small>{entry.detail}</small>}</a>
      </li>)}</ol>
    </FileSheet>
  </div>;
}
