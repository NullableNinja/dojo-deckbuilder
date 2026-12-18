// A record the shell shows live (the profile, the theme): the page reads it from storage every time instead of keeping
// its own copy, and hears every change to it, so an older copy held in memory can never be written back over the
// player's newer choice (decision 307: the name, avatar and accent that reverted on the next page change).
//
// Changes come from three places: this tab's writes through the adapter, a cloud merge
// (`applyRecords`, which sends the same notice), and another tab on this device (the browser's `storage` event).
// When the browser refuses a write, the choice is held for the rest of the visit, as the old in-page copy did.
// Framework-free, for Node tests.
import { recordName } from "../platform/save-manifest.ts";
import { onSaveChange, saveStorage, showLive } from "../platform/save-store.ts";

type Listener = () => void;
const held = new Map<string, string>();
const heldListeners = new Map<string, Set<Listener>>();

const tellHeld = (key: string) => { for (const listener of heldListeners.get(key) ?? []) listener(); };

/** The record's text: the copy held this visit when storage refused it, else what storage holds. */
export function readWatched(key: string): string | null {
  return held.get(key) ?? saveStorage.getItem(key);
}

/** Write the record through the adapter; when storage refuses, hold it for the visit and tell the watchers. */
export function writeWatched(key: string, value: string): boolean {
  try {
    saveStorage.setItem(key, value);
    held.delete(key);
    return true;
  } catch { /* storage blocked or the record unreadable: use the fallback */
    held.set(key, value);
    tellHeld(key);
    return false;
  }
}

/** Hear every change to the record, wherever it came from. Returns the unsubscribe function. */
export function watchRecord(key: string, listener: Listener): () => void {
  const name = recordName(key);
  const stopNotices = onSaveChange((change) => { if (change.name === name) listener(); });
  const stopLive = name ? showLive(name) : () => undefined;
  const listeners = heldListeners.get(key) ?? new Set<Listener>();
  listeners.add(listener);
  heldListeners.set(key, listeners);
  const otherTab = (event: StorageEvent) => { if (event.key === key || event.key === null) listener(); };
  if (typeof window !== "undefined") window.addEventListener("storage", otherTab);
  return () => {
    stopNotices();
    stopLive();
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", otherTab);
  };
}
