// The one goal always in view on Home (x-factor proposal 5): under the Merit strip, one 44px row with a brass bar and the
// nearest real reward ("Gold Star · 2,800 Merit · about 4 wins"); a tap goes there, and "What's ahead" opens the next
// few in order. Hidden until Orientation is done, so a new player's first screen stays "Fight the Dummy" (W1-06), and a
// goal whose page is still locked is never shown. The goal itself is app/home/next-goal.ts; the sheet is its own chunk
// (app/home/home-goal-ahead.tsx), loaded on the first tap, so Home's first screen carries only the line. Screens owns
// where this sits.
import { lazy, Suspense, useMemo, useState } from "react";
import { useCareer } from "../career/use-career";
import { needsOrientation } from "../learn/orientation-launch";
import { useModeAccess } from "../play/mode-gate";
import { serializeRoute } from "../shell/routing";
import { GoalBar } from "./home-goal-bar";
import { goalsAhead } from "./next-goal";
import "./home-goal.css";

const GoalsAhead = lazy(() => import("./home-goal-ahead"));

export function NextGoal() {
  const { state } = useCareer();
  const access = useModeAccess();
  const [ahead, setAhead] = useState(false);
  // The sheet stays mounted once loaded, so closing it hands focus back to "What's ahead".
  const [sheetLoaded, setSheetLoaded] = useState(false);
  const goals = useMemo(() => goalsAhead(state, 4, (route) => access.forRoute(route)?.open ?? true), [state, access]);
  const goal = goals[0];
  if (needsOrientation() || !goal) return null;
  const open = () => { setSheetLoaded(true); setAhead(true); };
  return <div className="next-goal">
    <a className="next-goal-line" href={serializeRoute(goal.route)}>
      <GoalBar goal={goal} />
      <span className="next-goal-words"><b>{goal.label}</b>{goal.detail && <small> · {goal.detail}</small>}</span>
    </a>
    {goals.length > 1 && <button type="button" className="next-goal-ahead" aria-haspopup="dialog" onClick={open}>What's ahead</button>}
    {sheetLoaded && <Suspense fallback={null}><GoalsAhead open={ahead} goals={goals} onClose={() => setAhead(false)} /></Suspense>}
  </div>;
}
