// The "kept aside" notice: when saved progress this build couldn't read was kept aside before a write
// (app/platform/unreadable-saves.ts), one paper toast says what it was and that nothing was deleted. Informational,
// never blocking; it reuses the toast lane's styles (both themes, 44px targets, no motion when reduced motion is asked).
import { useSyncExternalStore } from "react";
import { acknowledgeKept, keptThisVisit, onKeptAside, type KeptAside } from "./unreadable-saves";

let shown = keptThisVisit();
const subscribe = (listener: () => void) => onKeptAside(() => { shown = keptThisVisit(); listener(); });
const snapshot = () => shown;

/** The labels in a sentence: "your Story Mode progress", "A and B", "A, B and C". */
const listed = (labels: string[]) => (labels.length < 2 ? labels[0] ?? "" : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`);

/** One toast for everything kept aside this visit, until the player dismisses it. */
export function KeptAsideNotices() {
  const kept: KeptAside[] = useSyncExternalStore(subscribe, snapshot, snapshot);
  if (!kept.length) return null;
  const what = listed([...new Set(kept.map((entry) => entry.label))]);
  return <article className="paper-toast kept-aside" role="status">
    <div className="paper-toast-mark" aria-hidden="true">i</div>
    <div className="paper-toast-copy">
      <span>Kept aside</span>
      <strong>This version couldn't read {what}</strong>
      <p>A copy is kept on this device, so nothing was deleted. It starts fresh from here.</p>
    </div>
    <button type="button" className="paper-toast-close" onClick={acknowledgeKept} aria-label={`Dismiss: this version couldn't read ${what}`}>×</button>
  </article>;
}
