// The goal line's brass progress bar (app/home/home-goal.tsx), shared with the What's ahead sheet.
import type { HomeGoal } from "./next-goal";

export function GoalBar({ goal }: { goal: HomeGoal }) {
  return <span className="next-goal-bar" aria-hidden="true"><i style={{ width: `${Math.round(goal.fraction * 100)}%` }} /></span>;
}
