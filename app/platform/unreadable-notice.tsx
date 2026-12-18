// The "kept aside" notice: when saved progress this build couldn't read was kept aside before a write
// (app/platform/unreadable-saves.ts), one paper toast per record says so, in that module's words. Informational, never
// blocking; it reuses the toast lane's styles (both themes, 44px targets, no motion when reduced motion is asked).
import { useSyncExternalStore } from "react";
import { dismissKept, keptAsideWords, keptThisVisit, onKeptAside, type KeptAside } from "./unreadable-saves";

const subscribe = (listener: () => void) => onKeptAside(listener);

function KeptAsideItem({ entry }: { entry: KeptAside }) {
  const { title, message } = keptAsideWords(entry);
  return <article className="paper-toast kept-aside" role="status">
    <div className="paper-toast-mark" aria-hidden="true">i</div>
    <div className="paper-toast-copy">
      <span>Kept aside</span>
      <strong>{title}</strong>
      <p>{message}</p>
    </div>
    <button type="button" className="paper-toast-close" onClick={() => dismissKept(entry.key)} aria-label={`Dismiss: ${title}`}>×</button>
  </article>;
}

/** One toast per record kept aside this visit, until the player dismisses it. */
export function KeptAsideNotices() {
  const kept = useSyncExternalStore(subscribe, keptThisVisit, keptThisVisit);
  return <>{kept.map((entry) => <KeptAsideItem key={entry.key} entry={entry} />)}</>;
}
