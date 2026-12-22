// A Story bout can be played off the board while the board is on screen: the player handed it to Auto and left the mat
// (the Leave sheet's "Hand it to Auto and go", or Back), so the live bout pop-up (app/mat/live-bout.ts) plays it on over
// the board. When the mat notes its result (app/result/finished-bouts.ts) and announces it with AUTO_FINISHED_EVENT,
// the board files it at once; before, it filed only when it mounted (story-home.tsx settle) and kept offering the bout
// until a reload. While the pop-up holds the bout (playing it, then showing its result until Done) the board holds its
// sheets: they are modal, so one would shut the pop-up out, and the bout sheet would offer a second launch of a bout
// already playing. Flow only: the result is still filed by fileBoutResult, through the same door as "Back to the board".
import { useEffect, useRef, useState } from "react";
import { AUTO_FINISHED_EVENT, FINISHED_PUT_AWAY_EVENT, LIVE_BOUT_EVENT, readFinishedAway, reelSaveWaiting, REEL_RELEASED_EVENT } from "../mat/auto-finished.ts";
import { savedDuelEvent } from "../play/launch-queue";
import { SAGA_EVENT, sagaBoutResult } from "./story-launch";
import { boutKey, type SagaRun } from "./story-store";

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
/** What a Story pop-up holds the board for: a bout in the live pop-up, its result there, or a bout watched in Ringside. */
export type PopUpHold = "playing" | "result" | "ringside" | null;

/** The run as the hold reads it: which run it is, and the bout it has out, if any. */
type HoldRun = Pick<SagaRun, "chapterId" | "seed" | "actions"> & { bout?: { key: string } | null };

/** What every bout key of this run starts with: its key (story-store.ts boutKey) without the step it was out at. */
const runKeyStart = (run: HoldRun) => boutKey(run).replace(/\d+$/, "");

/**
 * Read from the device's records, without loading the pop-up: its result card waits in the finished-bout record until
 * Done, and a bout it plays is the mat's saved duel marked `reel`. Only this run's bouts count: a result card from this
 * run, or a reel save of the very bout the run has out. A reel save the pop-up cannot pick up loses its mark
 * (duel-save.ts dropReelMark), so the board never waits on it for good.
 */
export function storyPopUpHold(run: HoldRun | null): PopUpHold {
  if (!run) return null;
  const card = readFinishedAway()?.saved?.setup?.event;
  if (card?.kind === SAGA_EVENT && typeof card.id === "string" && card.id.startsWith(runKeyStart(run))) return "result";
  const playing = run.bout?.key ? savedDuelEvent() : null;
  return playing?.kind === SAGA_EVENT && playing.id === run.bout?.key && reelSaveWaiting() ? "playing" : null;
}

/**
 * The pop-up's hold, asked again whenever a bout moves in, finishes, loses its mark or has its result put away, whenever
 * another tab changes a saved record (its pop-up may play this run's bout, or put its result away: those events stay in
 * that tab), and whenever this tab is shown again.
 */
function usePopUpHold(run: HoldRun | null): PopUpHold {
  const [hold, setHold] = useState(() => storyPopUpHold(run));
  const ask = () => setHold(storyPopUpHold(run));
  useEffect(ask, [run?.chapterId, run?.seed, run?.actions.length, run?.bout?.key]); // eslint-disable-line react-hooks/exhaustive-deps -- a new step of the run is asked once
  useWindowEvents([LIVE_BOUT_EVENT, AUTO_FINISHED_EVENT, FINISHED_PUT_AWAY_EVENT, REEL_RELEASED_EVENT, "storage", "visibilitychange"], true, ask);
  return hold;
}

/** Whether the mat has noted a result for this bout key (module level, so the listener is bound once per key). */
const boutResultNoted = (key: string) => sagaBoutResult(key) !== null;

/**
 * The board's side of a bout played off it: `takeIn` (file the stored Saga, quietly) runs when the run's bout out
 * finished in the pop-up, and the pop-up's hold on this run is returned for the board to wait on.
 */
export function useBoardBoutReturn(run: HoldRun | null, takeIn: () => void): PopUpHold {
  useBoutFinishedElsewhere(run?.bout?.key ?? null, boutResultNoted, takeIn);
  return usePopUpHold(run);
}
