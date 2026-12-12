// What a sync that brought progress here says to the player (owner, Dec 12: "I get this toast every couple minutes").
//
// The career updates in place: the career store reads it again and every page that shows it follows. So does any record
// something on the page shows live (a watched record, the picture: `showLive` in app/platform/save-store.ts). A sync that
// changed only those says nothing. Any other record is read once per page, so one quiet note per visit offers a refresh. It never interrupts a bout, Autopilot, a pack opening or anything else holding the shell
// (app/shell/shell-busy.ts): it waits for the shell to be quiet. Once it has shown (dismissed or used) it stays away
// for the rest of the visit.
import { shellHolds, subscribeShellBusy } from "../shell/shell-busy.ts";
import { saveKey, shownLive, visitStorage } from "./save-store.ts";
import { softFailure } from "./soft-failure.ts";

/** This tab has shown the note (a visit record: it lasts across the Refresh it offers). */
const NOTED = saveKey("cloud-arrival-noted");
/** The career store reads the career again on every merge (app/platform/cloud-runtime.ts, `device.apply`). */
const CAREER = "paper-fu-career-v1";

export type ArrivalNotice = "silent" | "shown" | "held" | "already";

let notedHere = false;
let stopWaiting: (() => void) | null = null;

/** True when something that arrived is read once per page, so the page shows it only after a refresh. */
export const needsRefresh = (applied: readonly string[]) => applied.some((name) => name !== CAREER && !shownLive(name));

function alreadyNoted() {
  if (notedHere) return true;
  try { return visitStorage.getItem(NOTED) !== null; } catch (error) { softFailure("sync-notice-read", error); return false; }
}
function markNoted() {
  notedHere = true;
  // Storage blocked: the note shows once per page instead of once per visit.
  try { visitStorage.setItem(NOTED, "1"); } catch (error) { softFailure("sync-notice-write", error); }
}

/** Say (or not) that progress arrived. `show` raises the note; it runs at most once per visit, when the shell is quiet. */
export function noticeArrival(applied: readonly string[], show: () => void): ArrivalNotice {
  if (!needsRefresh(applied)) return "silent";
  if (alreadyNoted()) return "already";
  if (shellHolds().length) {
    // One note waits at a time: a later arrival only replaces what it will say, never adds a second.
    stopWaiting?.();
    stopWaiting = subscribeShellBusy(() => {
      if (shellHolds().length) return;
      stopWaiting?.();
      stopWaiting = null;
      noticeArrival(applied, show);
    });
    return "held";
  }
  markNoted();
  show();
  return "shown";
}

/** Tests: forget this page's "noted" and a waiting note. */
export function resetSyncNotice() { stopWaiting?.(); stopWaiting = null; notedHere = false; }
