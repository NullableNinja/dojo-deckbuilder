// The Forge's performance ledger on this device (app/forge/forge-ledger.ts), shared by every screen that shows it: one cached
// copy, written through the pure ledger functions and announced to the others. Matches are recorded through
// app/forge/forge-ledger-record.ts, which needs the engine; this store does not, so Home can show the ledger cheaply.
import { useSyncExternalStore } from "react";
import { emptyLedger, forgetCard, LEDGER_KEY, readLedgerFrom, writeLedgerTo, type ForgeLedger } from "./forge-ledger.ts";
import { saveKey, saveStorage } from "../platform/save-store.ts";
import { watchRecord } from "../result/watched-record.ts";

const listeners = new Set<() => void>();
let cached: ForgeLedger | null = null;

// Through the storage adapter, so the record carries its change time and sends the change notice cloud sync hears.
const storage = () => saveStorage;
const notify = () => { for (const listener of listeners) listener(); };
// A cloud merge, a loaded save or another tab may replace the ledger: drop the cached copy and read it again.
watchRecord(saveKey(LEDGER_KEY), () => { cached = null; notify(); });

export function ledgerNow(): ForgeLedger {
  return cached ??= readLedgerFrom(storage());
}

/** Keep a new ledger (a ledger the browser will not store still counts for this visit) and tell the screens. */
export function commitLedger(next: ForgeLedger) {
  if (next === ledgerNow()) return;
  writeLedgerTo(storage(), next);
  cached = next;
  notify();
}

/** Forget a removed design's record, once its Undo has passed. */
export const forgetForgedCard = (uid: string) => commitLedger(forgetCard(ledgerNow(), uid));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const serverLedger = emptyLedger();
/** The ledger, re-rendering when it changes here or in another tab. */
export function useForgeLedger(): ForgeLedger {
  return useSyncExternalStore(subscribe, ledgerNow, () => serverLedger);
}
