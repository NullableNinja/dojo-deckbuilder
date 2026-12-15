// The way back from the Instant Replay to the match result it was opened from (docs/design/result-page/plan.md M5).
// "Watch the replay" on a result that the bout reel cannot play opens the replay page, which unmounts the mat; the
// finished save is kept for the rest of the visit, so the replay page can offer "‹ Back to the result" and reopen the
// same result the way the Auto card's "See the result" does (no K.O. beat, nothing filed or paid twice).
import type { SavedSession } from "../mat/engine-session.ts";
import { visitStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
const KEY = saveKey("paper-fu-result-return-v1");
const REPLAY_PRACTICE_KEY = saveKey("paper-fu-replay-practice-return-v1");
type Kept = { code: string; saved: SavedSession; move?: number };
type ReplayPractice = { code: string; move: number; redoId: string };

/** Keep the result's finished save for its replay code, just before the replay page opens. */
export function keepResultFor(code: string, saved: SavedSession, move = 0) {
  forgetReplayPractice();
  try { visitStorage.setItem(KEY, JSON.stringify({ code, saved, move } satisfies Kept)); } catch { /* storage blocked: no way back, as before */ }
}

/** The finished save whose result opened this replay, or null (a replay opened from the archive or a shared link). */
export function resultFor(code: string | undefined): SavedSession | null {
  return keptResult(code)?.saved ?? null;
}

function keptResult(code: string | undefined): Kept | null {
  if (!code) return null;
  try {
    const kept = JSON.parse(visitStorage.getItem(KEY) ?? "null") as Kept | null;
    return kept && kept.code === code && kept.saved?.setup ? kept : null;
  } catch { /* storage blocked or the record unreadable: use the fallback */ return null; }
}

/** The way back was taken (or is no longer wanted). */
export function forgetResult() {
  try { visitStorage.removeItem(KEY); } catch { /* blocked */ }
}

/** Keep the exact replay cursor while its detached practice completes. */
export function keepReplayPractice(code: string, move: number, redoId: string) {
  try { visitStorage.setItem(REPLAY_PRACTICE_KEY, JSON.stringify({ code, move, redoId } satisfies ReplayPractice)); } catch { /* visit storage is optional */ }
}

export function forgetReplayPractice() {
  try { visitStorage.removeItem(REPLAY_PRACTICE_KEY); } catch { /* visit storage is optional */ }
}

function replayPractice(): ReplayPractice | null {
  try {
    const entry = JSON.parse(visitStorage.getItem(REPLAY_PRACTICE_KEY) ?? "null") as ReplayPractice | null;
    return entry && typeof entry.code === "string" && Number.isSafeInteger(entry.move) && entry.move >= 0 && typeof entry.redoId === "string" ? entry : null;
  } catch { return null; }
}

export function replayForPractice(event: SavedSession["setup"]["event"]) {
  const entry = event?.kind === "redo" ? replayPractice() : null;
  return entry && event?.id === entry.redoId ? entry : null;
}

export function replayInitialMove(code: string | null): number {
  if (!code) return 0;
  const entry = replayPractice();
  if (entry?.code === code) return entry.move;
  const fromResult = keptResult(code)?.move;
  return typeof fromResult === "number" && Number.isSafeInteger(fromResult) && fromResult >= 0 ? fromResult : 0;
}
