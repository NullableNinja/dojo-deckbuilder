// A Story bout can be played off the board while the board is on screen: the player handed it to Auto and left the mat
// (the Leave sheet's "Hand it to Auto and go", or Back), so the live bout pop-up (app/mat/live-bout.ts) plays it on over
// the board. When the mat notes its result (app/result/finished-bouts.ts) and announces it with AUTO_FINISHED_EVENT,
// the board files it at once; before, it filed only when it mounted (story-home.tsx settle) and kept offering the bout
// until a reload. While the pop-up holds the bout (playing it, then showing its result until Done) the board holds its
// sheets: they are modal, so one would shut the pop-up out, and the bout sheet would offer a second launch of a bout
// already playing. Flow only: the result is still filed by fileBoutResult, through the same door as "Back to the board".
import { useEffect, useRef, useState } from "react";
import { AUTO_FINISHED_EVENT, FINISHED_PUT_AWAY_EVENT, LIVE_BOUT_EVENT, readFinishedAway, reelSaveWaiting } from "../mat/auto-finished.ts";
import { savedDuelEvent } from "../play/launch-queue";
import { SAGA_EVENT, sagaBoutResult } from "./story-launch";

/** Listens on the window for these events while `active`; `onEvent` is read fresh on each event. */
function useWindowEvents(names: readonly string[], active: boolean, onEvent: () => void) {
  const latest = useRef(onEvent);
  latest.current = onEvent;
  const joined = names.join(" ");
  useEffect(() => {
    if (!active || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const each = joined.split(" ");
    const run = () => latest.current();
    each.forEach((name) => window.addEventListener(name, run));
    return () => each.forEach((name) => window.removeEventListener(name, run));
  }, [joined, active]);
}

/**
 * Runs `onFinished` when a bout finished elsewhere and `key` (the run's bout out on the mat, or null) now has a noted
 * result (`hasResult`). Nothing happens for another bout's result, or while no bout is out.
 */
function useBoutFinishedElsewhere(key: string | null, hasResult: (key: string) => boolean, onFinished: () => void) {
  useWindowEvents([AUTO_FINISHED_EVENT], Boolean(key), () => { if (key && hasResult(key)) onFinished(); });
}

/** What the live bout pop-up holds of Story Mode's: a bout it is playing, the result card of one it finished, or nothing. */
export type PopUpHold = "playing" | "result" | null;

/**
 * Read from the device's records, without loading the pop-up: its result card waits in the finished-bout record until
 * Done, and a bout it plays is the mat's saved duel marked `reel` (the mat does not resume one).
 */
function storyPopUpHold(): PopUpHold {
  if (readFinishedAway()?.saved?.setup?.event?.kind === SAGA_EVENT) return "result";
  return reelSaveWaiting() && savedDuelEvent()?.kind === SAGA_EVENT ? "playing" : null;
}

/** The pop-up's hold, asked again whenever a bout moves in, finishes, or has its result put away. */
function usePopUpHold(): PopUpHold {
  const [hold, setHold] = useState(storyPopUpHold);
  useWindowEvents([LIVE_BOUT_EVENT, AUTO_FINISHED_EVENT, FINISHED_PUT_AWAY_EVENT], true, () => setHold(storyPopUpHold()));
  return hold;
}

/** Whether the mat has noted a result for this bout key (module level, so the listener is bound once per key). */
const boutResultNoted = (key: string) => sagaBoutResult(key) !== null;

/**
 * The board's side of a bout played off it: `takeIn` (file the stored Saga, quietly) runs when the run's bout out
 * (`key`) finished in the pop-up, and the pop-up's hold is returned for the board to wait on.
 */
export function useBoardBoutReturn(key: string | null, takeIn: () => void): PopUpHold {
  useBoutFinishedElsewhere(key, boutResultNoted, takeIn);
  return usePopUpHold();
}
