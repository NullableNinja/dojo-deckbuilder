// The "not saved" notice: one paper toast per record whose last write failed (app/platform/save-health.ts), with a
// Retry button, followed by the "kept aside" notice for saved progress this version couldn't read (unreadable-notice.tsx). It stays until a write works or the player dismisses it, never blocks the page, and reuses the toast
// lane's styles (both themes, 44px targets, no motion when reduced motion is asked for).
import { useEffect, useState, useSyncExternalStore } from "react";
import { onSaveTrouble, saveTroubles, type SaveTrouble } from "../career/career";
import { KeptAsideNotices } from "./unreadable-notice";

let shown = saveTroubles();
const subscribe = (listener: () => void) => onSaveTrouble(() => { shown = saveTroubles(); listener(); });
const snapshot = () => shown;

function SaveTroubleItem({ trouble, onDismiss }: { trouble: SaveTrouble; onDismiss: () => void }) {
  const [failedAgain, setFailedAgain] = useState(false);
  const retry = () => setFailedAgain(!trouble.retry());
  return <article className="paper-toast paper-toast--critical save-trouble" role="alert">
    <div className="paper-toast-mark" aria-hidden="true">!</div>
    <div className="paper-toast-copy">
      <span>Not saved</span>
      <strong>{trouble.label} isn't saved yet</strong>
      <p>{failedAgain ? "Still can't save: this browser's storage is full or blocked. Free some space, then retry." : "This browser refused the save (storage full or blocked). Leaving or reloading now would lose the latest progress."}</p>
      <button type="button" className="paper-toast-action" onClick={retry}>Retry save</button>
    </div>
    <button type="button" className="paper-toast-close" onClick={onDismiss} aria-label={`Dismiss: ${trouble.label} isn't saved yet`}>×</button>
  </article>;
}

/** Every area waiting for a working save, as sticky toasts. A dismissed one comes back when another write fails. */
export function SaveTroubleNotices() {
  const troubles = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [dismissed, setDismissed] = useState<ReadonlySet<SaveTrouble>>(new Set());
  useEffect(() => { setDismissed((current) => new Set([...current].filter((trouble) => troubles.includes(trouble)))); }, [troubles]);
  return <>{troubles.filter((trouble) => !dismissed.has(trouble)).map((trouble) => <SaveTroubleItem key={trouble.area} trouble={trouble} onDismiss={() => setDismissed((current) => new Set([...current, trouble]))} />)}<KeptAsideNotices /></>;
}
