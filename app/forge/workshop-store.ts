// The Workshop record on this device (app/forge/workshop.ts), shared by every screen that shows it (the Forge's Workshop
// page, the Fighter Upgrades sheet, the Play setup's "My upgrades" row): one cached copy, announced to the others, and
// another tab's change picked up through the storage event. Every read and write goes through the storage adapter
// (app/platform/save-store.ts) and is wrapped: blocked storage means an empty workshop and a refused write, never a crash.
import { useSyncExternalStore } from "react";
import { careerStore } from "../career/career.ts";
import { saveStorage } from "../platform/save-store.ts";
import { watchRecord } from "../result/watched-record.ts";
import { cleanWorkshop, emptyWorkshop, forStorage, paidUpgrades, REPRINTED, type Workshop } from "./workshop.ts";
import { NO_UPGRADES, type UpgradeProfile } from "./workshop-table.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { writeGuarded } from "../platform/unreadable-saves.ts";
export const WORKSHOP_KEY = saveKey("paper-fu-forge-workshop-v1");
/** This visit: a Gold Star spent during it can be returned until the page is left (app/forge/workshop.ts returnSpend). */
export const WORKSHOP_VISIT = `visit-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

const listeners = new Set<() => void>();
let cached: Workshop | null = null;

const storage = () => (saveStorage.available ? saveStorage : null);
const notify = () => { for (const listener of listeners) listener(); };
// A cloud merge, a loaded save or another tab may replace the record: drop the cached copy and read it again.
watchRecord(WORKSHOP_KEY, () => { cached = null; notify(); });

/**
 * The stored record, made safe. A First Printing record is moved onto the Second Printing on the way in
 * (app/forge/workshop.ts reprintRefinements) and written back once, so the move runs a single time per device.
 */
function read(): Workshop {
  try {
    const store = storage();
    const raw = store?.getItem(WORKSHOP_KEY);
    if (!raw) return emptyWorkshop();
    const stored = JSON.parse(raw);
    const workshop = cleanWorkshop(stored);
    // An older record is moved once; a newer build's is never written back from reading it (the next commit keeps it aside).
    if (stored?.v !== workshop.v && !(typeof stored?.v === "number" && stored.v > REPRINTED)) {
      try { store?.setItem(WORKSHOP_KEY, JSON.stringify(forStorage(workshop))); } catch { /* Kept in memory; the move runs again next visit. */ }
    }
    return workshop;
  } catch { /* storage blocked or the record unreadable: use the fallback */ return emptyWorkshop(); }
}

/** A stored Workshop record this build can read: a JSON object of this build's version or older. */
function workshopReadable(text: string): boolean {
  try { const stored = JSON.parse(text); return Boolean(stored) && typeof stored === "object" && !(typeof stored.v === "number" && stored.v > REPRINTED); } catch (error) { softFailure("workshop-unreadable", error); return false; }
}

/** The workshop as it stands. */
export function workshopNow(): Workshop {
  return cached ??= read();
}

/** Keep a new workshop record. When the browser will not store it, nothing changes and `ok` is false. */
export function commitWorkshop(next: Workshop): { ok: boolean } {
  try {
    const store = storage();
    if (!store || !writeGuarded(store, WORKSHOP_KEY, JSON.stringify(forStorage(next)), "Workshop record", workshopReadable)) return { ok: false };
    cached = next;
    notify();
    return { ok: true };
  } catch { return { ok: false }; }
}

/** What the player's own matches carry on this device right now: the upgrades the career's Gold Stars paid for (app/forge/workshop-table.ts). Never throws. */
export function currentUpgrades(): UpgradeProfile {
  try { return paidUpgrades(workshopNow(), careerStore.get().state); } catch (error) { softFailure("forge: paid upgrades", error); return NO_UPGRADES; }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const serverWorkshop = emptyWorkshop();
/** The workshop, re-rendering when it changes here or in another tab. */
export function useWorkshop(): Workshop {
  return useSyncExternalStore(subscribe, workshopNow, () => serverWorkshop);
}
