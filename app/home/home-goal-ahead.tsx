// "What's ahead" (app/home/home-goal.tsx): the next few goals in a file sheet, nearest first, each a link to where it is
// earned. Its own chunk, loaded on the first tap, so Home's first screen does not carry the sheet or its styles.
import { serializeRoute } from "../shell/routing";
import { FileSheet } from "../ui/file-sheet";
import { GoalBar } from "./home-goal-bar";
import type { HomeGoal } from "./next-goal";
import "./home-goal-ahead.css";

export default function GoalsAhead({ open, goals, onClose }: { open: boolean; goals: HomeGoal[]; onClose: () => void }) {
  return <FileSheet open={open} onClose={onClose} eyebrow="Your next rewards" title="What's ahead">
    <ol className="next-goal-list">{goals.map((entry) => <li key={entry.id}>
      <a href={serializeRoute(entry.route)} onClick={onClose}><GoalBar goal={entry} /><b>{entry.label}</b>{entry.detail && <small>{entry.detail}</small>}</a>
    </li>)}</ol>
  </FileSheet>;
}
