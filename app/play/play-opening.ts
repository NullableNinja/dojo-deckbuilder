// What #play opens on. PLAY always reaches the game choice (decision 120/124: Pick a game is step 1; owner, Dec 18:
// "The play button automatically opens a battle now, it doesn't let me choose what type of game to play"). A match kept
// on the mat reopens there only when the player asked for it (Resume the match, Pick up where you left off, the pop-up's
// Take over: #play/resume) or when the mat was on screen in this tab a moment ago (a reload mid-bout, decision 256, AR-15).
// playOpening is pure, for tests; the visit-scoped marker below is the only storage it touches.
import { saveKey, tryRemove, tryWrite, visitStorage } from "../platform/save-store.ts";

export type PlayOpening = "launch" | "hotseat" | "resume" | "setup";

export type PlayOpeningFacts = {
  /** A special match queued by another page (the Daily Bout, Orientation Day, a Story bout). */
  launch: boolean;
  /** A pass-and-play match to put back on the mat. */
  hotseat: boolean;
  /** The mat's own save holds a match it would resume (app/mat/saved-match.ts duelSaveToResume). */
  kept: boolean;
  /** The address asked for the kept match (#play/resume). */
  resumeAsked: boolean;
  /** The mat was on screen in this tab when the page last unloaded (a reload, not a trip through another page). */
  matWasOnScreen: boolean;
};

export function playOpening(facts: PlayOpeningFacts): PlayOpening {
  if (facts.launch) return "launch";
  if (facts.hotseat) return "hotseat";
  return facts.kept && (facts.resumeAsked || facts.matWasOnScreen) ? "resume" : "setup";
}

const MAT_ON_SCREEN = saveKey("play-mat-on-screen");

/** Set while Play shows the mat, cleared when it shows the setup or Play unmounts. A reload skips the unmount, so it stays. */
export function markMatOnScreen(onScreen: boolean): void {
  // Storage blocked: nothing is kept, and a reload opens the setup.
  if (onScreen) tryWrite(visitStorage, MAT_ON_SCREEN, "1"); else tryRemove(visitStorage, MAT_ON_SCREEN);
}

export function matWasOnScreen(): boolean {
  return visitStorage.getItem(MAT_ON_SCREEN) === "1"; // the adapter reads a blocked store as empty: the setup opens
}
