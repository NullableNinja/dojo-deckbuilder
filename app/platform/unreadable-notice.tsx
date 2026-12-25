// The "kept aside" notice: when saved progress this build couldn't read was kept aside before a write, or an arriving
// copy had no room to be saved here (app/platform/unreadable-saves.ts), one paper note per record says so, in that
// module's words, heading included. Informational, never blocking: it waits out a live match or an open overlay
// (app/shell/shell-busy-hooks.ts toastWaits), closes on × or Escape, and wears the toast lane's note styles (both themes, 44px targets, no motion when reduced motion is asked).
import { useSyncExternalStore } from "react";
import { dismissKept, keptAsideWords, keptThisVisit, onKeptAside, type KeptAside } from "./unreadable-saves";

const subscribe = (listener: () => void) => onKeptAside(listener);

function KeptAsideItem({ entry }: { entry: KeptAside }) {
  const { heading, title, message } = keptAsideWords(entry);
  return <article className="paper-toast paper-toast--note paper-toast--variant-1" role="status" onKeyDown={(event) => { if (event.key === "Escape") dismissKept(entry.key); }}>
    <i className="paper-toast-tape" aria-hidden="true" />
    <div className="paper-toast-mark" aria-hidden="true">•</div>
    <div className="paper-toast-copy">
      <span>{heading}</span>
      <strong>{title}</strong>
      <p>{message}</p>
    </div>
    <button type="button" className="paper-toast-close" onClick={() => dismissKept(entry.key)} aria-label={`Dismiss: ${title}`}>×</button>
  </article>;
}

/** One note per record kept aside this visit, until the player dismisses it; none while `held` (a live match, an overlay). */
export function KeptAsideNotices({ held }: { held: boolean }) {
  const kept = useSyncExternalStore(subscribe, keptThisVisit, keptThisVisit);
  return held ? null : <>{kept.map((entry) => <KeptAsideItem key={`${entry.key}:${entry.result}:${entry.outcome}`} entry={entry} />)}</>;
}
