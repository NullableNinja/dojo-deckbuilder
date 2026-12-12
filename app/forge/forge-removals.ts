// A removed binder design waits for Undo; once the wait is over, a design that did not come back loses its stored
// picture and its ledger record. Framework-free, so Node tests it: the clock and the clean-up are passed in.
import type { Binder, BinderEntry, Removal } from "./forge-binder.ts";

type Deps = { wait: number; binderNow: () => Binder; discard: (entry: BinderEntry) => void; setTimer?: (run: () => void, wait: number) => unknown };

/** The latest removal of each uid: a design removed, put back and removed again waits out its newest Undo window. */
const latest = new Map<string, Removal>();

/**
 * Discard a removed design after `wait`, unless Undo brought it back. Each removal keeps its own timer: a later
 * removal, or leaving the Forge, never cancels an earlier one's clean-up.
 */
export function discardLater(removal: Removal, { wait, binderNow, discard, setTimer = setTimeout }: Deps): void {
  const { uid } = removal.entry;
  latest.set(uid, removal);
  setTimer(() => {
    if (latest.get(uid) !== removal) return;
    latest.delete(uid);
    if (!binderNow().designs.some((entry) => entry.uid === uid)) discard(removal.entry);
  }, wait);
}
