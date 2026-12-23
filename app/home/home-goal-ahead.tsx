// "What's ahead" (app/home/home-goal.tsx): the Gold Stars waiting to be spent, then the next few goals in a file sheet,
// nearest first, each a link to where it is earned or spent. Its own chunk, loaded on the first tap, so Home's first screen does not carry the sheet or its styles.
import { serializeRoute } from "../shell/routing";
import { FileSheet } from "../ui/file-sheet";
import { GoalBar } from "./home-goal-bar";
import type { HomeGoal } from "./next-goal";
import type { SiteRoute } from "../shell/routing";
import { useGoldStarGoals } from "./home-goal-filing";
import "./home-goal-ahead.css";

/** The next few goals, with the Gold Stars waiting to be spent first: they are a reward already in hand. */
export default function GoalsAhead({ open, goals, opens, onClose }: { open: boolean; goals: HomeGoal[]; opens: (route: SiteRoute) => boolean; onClose: () => void }) {
  const { stars } = useGoldStarGoals(opens);
  return <FileSheet open={open} onClose={onClose} eyebrow="Your next rewards" title="What's ahead">
    <ol className="next-goal-list">{(stars ? [stars, ...goals] : goals).map((entry) => <li key={entry.id}>
      <a href={serializeRoute(entry.route)} onClick={onClose}><GoalBar goal={entry} /><b>{entry.label}</b>{entry.detail && <small>{entry.detail}</small>}</a>
    </li>)}</ol>
  </FileSheet>;
}
