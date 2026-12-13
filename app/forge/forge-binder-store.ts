// The Forge binder on this device, shared by every screen that shows it (the Card Forge, the Play setup's Forge Five
// row): one cached copy, written through app/forge/forge-binder.ts and announced to the others. Another tab's change is
// picked up like a cloud merge or a loaded save: the cached copy is dropped and read again.
import { useSyncExternalStore } from "react";
import { BINDER_KEY, BINDER_V1_KEY, emptyBinder, readBinderFrom, writeBinderTo, type Binder } from "./forge-binder.ts";
import { saveKey, saveStorage } from "../platform/save-store.ts";
import { watchRecord } from "../result/watched-record.ts";

const listeners = new Set<() => void>();
let cached: Binder | null = null;

// Through the storage adapter, so the record carries its change time and sends the change notice cloud sync hears.
const storage = () => saveStorage;
const notify = () => { for (const listener of listeners) listener(); };
const forget = () => { cached = null; notify(); };
for (const name of [BINDER_KEY, BINDER_V1_KEY]) watchRecord(saveKey(name), forget);

/** The binder as it stands. */
export function binderNow(): Binder {
  return cached ??= readBinderFrom(storage());
}

/** Keep a new binder. When the browser will not store it, nothing changes and `ok` is false. */
export function commitBinder(next: Binder): { ok: boolean } {
  const result = writeBinderTo(storage(), next);
  if (result.ok) { cached = next; notify(); }
  return result;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const serverBinder = emptyBinder();
/** The binder, re-rendering when it changes here or in another tab. */
export function useForgeBinder(): Binder {
  return useSyncExternalStore(subscribe, binderNow, () => serverBinder);
}
