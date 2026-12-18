// Starting a redo (app/result/redo.ts) from the result, Sensei's Review, Instant Replay or the Kata list: note it on the
// list, queue it for #play with its cut save, and go there. The mat resumes the save with the player's seat in hand.
import type { SavedSession } from "../mat/engine-session.ts";
import { openActivityBout } from "../today/event-handoff.ts";
import { useModeAccess } from "../play/mode-gate";
import { noteRedoStart, REDO_GATE_MODE, redoSave } from "./redo.ts";
import { forgetReplayPractice, keepReplayPractice } from "./result-return.ts";

/** Whether Redo the Meeting is open to this player: Kata Problems' gate (redo.ts REDO_GATE_MODE). */
export const useRedosOpen = () => useModeAccess().forMode(REDO_GATE_MODE)?.open ?? true;

/** Play a saved redo again (the Kata list's "Try again"). */
export function launchRedoSave(save: SavedSession, round = 1, replayCode?: string) {
  const { setup } = save;
  const seat = setup.humanSeats[0] ?? 0;
  const redoId = setup.event?.id;
  const event: NonNullable<SavedSession["setup"]["event"]> = {
    ...setup.event,
    kind: "redo",
    context: { title: `Practice redo · round ${round}`, badge: "Practice", facts: [{ label: "Rewards", value: "Practice bouts earn no Merit." }] },
  };
  const restored: SavedSession = { ...save, setup: { ...setup, event } };
  return openActivityBout({
    mode: setup.mode, fighterId: setup.fighters[seat] ?? setup.fighters[0], opponentId: setup.fighters.find((_, index) => index !== seat) ?? setup.fighters[0],
    seed: setup.seed, table: setup.table ?? {}, difficulty: setup.difficulty ?? "certified", event,
    ...(setup.characterCards ? { characterCards: setup.characterCards } : {}), restore: restored,
  }, { beforeOpen: () => {
    if (replayCode && redoId) keepReplayPractice(replayCode, save.decisions.length, redoId);
    else forgetReplayPractice();
    noteRedoStart(save, round);
  } });
}

/** Cut a finished match at decision `at` and play it from there. Returns whether the mat opened. */
export function launchRedo(saved: SavedSession, at: number, round = 1, replayCode?: string): boolean {
  const save = redoSave(saved, at);
  return save ? launchRedoSave(save, round, replayCode) : false;
}
