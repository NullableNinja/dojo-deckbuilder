// The one goal always in view on Home (x-factor proposal 5): under the Merit strip, one 44px row with a brass bar and the
// nearest real reward ("Gold Star · 2,800 Merit · about 4 wins"), or a level ready to file with the Gold Stars waiting
// ("11 Gold Stars to spend · File Auntie Parry's level 3"); a tap goes there, and "What's ahead" opens the next few in
// order. Hidden until Orientation is done, so a new player's first screen stays "Fight the Dummy" (W1-06), and a
// goal whose page is still locked is never shown. The goal itself is app/home/next-goal.ts; the sheet is its own chunk
// (app/home/home-goal-ahead.tsx), loaded on the first tap, so Home's first screen carries only the line. Screens owns
// where this sits.
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useCareer } from "../career/use-career";
import { needsOrientation } from "../learn/orientation-launch";
import { useModeAccess } from "../play/mode-gate";
import { serializeRoute } from "../shell/routing";
import { GoalBar } from "./home-goal-bar";
import { goalsAhead, type HomeGoal } from "./next-goal";
import "./home-goal.css";

const GoalsAhead = lazy(() => import("./home-goal-ahead"));
const FilingGoalLine = lazy(() => import("./home-goal-filing"));

/** The line itself: the bar, the reward first, then how far there is to go. */
function GoalLine({ goal }: { goal: HomeGoal }) {
  return <a className="next-goal-line" href={serializeRoute(goal.route)}>
    <GoalBar goal={goal} />
    <span className="next-goal-words"><b>{goal.label}</b>{goal.detail && <small> · {goal.detail}</small>}</span>
  </a>;
}
const drawLine = (goal: HomeGoal) => <GoalLine goal={goal} />;

export function NextGoal() {
  const { state } = useCareer();
  const access = useModeAccess();
  const [ahead, setAhead] = useState(false);
  // The sheet stays mounted once loaded, so closing it hands focus back to "What's ahead".
  const [sheetLoaded, setSheetLoaded] = useState(false);
  const opens = useCallback((route: Parameters<typeof access.forRoute>[0]) => access.forRoute(route)?.open ?? true, [access]);
  const goals = useMemo(() => goalsAhead(state, 4, opens), [state, opens]);
  const goal = goals[0];
  // A level ready to file outranks the nearest goal (app/home/filing-goal.ts). Its check reads the workshop, so it loads
  // once Home has painted; the nearest goal holds the line until then.
  const [painted, setPainted] = useState(false);
  useEffect(() => { setPainted(true); }, []);
  if (needsOrientation() || !goal) return null;
  const open = () => { setSheetLoaded(true); setAhead(true); };
  return <div className="next-goal">
    {painted ? <Suspense fallback={<GoalLine goal={goal} />}><FilingGoalLine goal={goal} opens={opens} render={drawLine} /></Suspense> : <GoalLine goal={goal} />}
    {goals.length > 1 && <button type="button" className="next-goal-ahead" aria-haspopup="dialog" onClick={open}>What's ahead</button>}
    {sheetLoaded && <Suspense fallback={null}><GoalsAhead open={ahead} goals={goals} opens={opens} onClose={() => setAhead(false)} /></Suspense>}
  </div>;
}
