// The notification dot (app/today/open-tasks.ts): a small ember dot with its count's words for screen readers, so the
// colour is never the only signal. Decorative to sighted readers beside a label; nothing while there is nothing to do.
import { dotLabel, type OpenTask } from "../today/open-tasks.ts";
import "./task-dot.css";

export function TaskDot({ tasks, className = "" }: { tasks: readonly OpenTask[]; className?: string }) {
  if (!tasks.length) return null;
  return <span className={`task-dot ${className}`.trim()} title={dotLabel(tasks)}>
    <span aria-hidden="true" className="task-dot-mark" />
    <span className="sr-only">{` (${dotLabel(tasks)})`}</span>
  </span>;
}
