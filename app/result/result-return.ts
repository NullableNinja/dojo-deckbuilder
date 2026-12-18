// The way back to a match result (docs/design/result-page/plan.md M5). "Watch the replay" on a result that the bout
// reel cannot play opens the replay page, which unmounts the mat; the finished save is kept for the rest of the visit,
// so the replay page can offer "‹ Back to the result" and reopen the same result the way the Auto card's "See the
// result" does (no K.O. beat, nothing filed or paid twice). A result on screen when the tab reloads, or when the phone
// discards the tab, comes back the same way, once: only for the player who is in, only while its filing is still in
// that player's ledger (so reopening can only read it back, never file it again), and only within the visit's day.
import type { SavedSession } from "../mat/engine-session.ts";
import { queueLaunch, type LaunchRequest } from "../play/launch-queue.ts";
import { saveStorage, tryRemove, tryWrite, visitStorage } from "../platform/save-store.ts";
import { recordsOwner } from "../platform/slot-state.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { parseRoute } from "../shell/routing.ts";

import { saveKey } from "../platform/save-manifest.ts";
const KEY = saveKey("paper-fu-result-return-v1");
const REPLAY_PRACTICE_KEY = saveKey("paper-fu-replay-practice-return-v1");
const SHOWN_KEY = saveKey("paper-fu-result-shown-v1");
/** The filing ledger app/result/match-filing.ts keeps per player (read here without loading the filing code at boot). */
const FILED_LEDGER_KEY = saveKey("filed-matches-v1");
/** A kept result this old or older is from another sitting, not a reload: it is dropped. */
const SHOWN_MAX_AGE_MS = 12 * 60 * 60 * 1000;
type Kept = { code: string; saved: SavedSession; move?: number };
/** The result on screen: its finished save, the id it was filed under, whose records it was filed into, and when. */
type Shown = { saved: SavedSession; resultId: string; owner: string | null; at: number };
type ReplayPractice = { code: string; move: number; redoId: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isFinishedSave = (value: unknown): value is SavedSession => isRecord(value) && isRecord(value.setup);
/** A finished save complete enough to open a mat from (a damaged record must never stop the game from starting). */
const isOpenableSave = (value: unknown): value is SavedSession => {
  if (!isFinishedSave(value) || !Array.isArray(value.decisions)) return false;
  const setup = value.setup as Record<string, unknown>;
  return typeof setup.mode === "string" && Number.isFinite(setup.seed) && Array.isArray(setup.fighters) && setup.fighters.length > 0 && setup.fighters.every((id) => typeof id === "string");
};
const isShown = (value: unknown): value is Shown => isRecord(value) && isOpenableSave(value.saved) && typeof value.resultId === "string"
  && (value.owner === null || typeof value.owner === "string") && Number.isFinite(value.at);

/** A record that passes `valid`, or null (none kept, storage blocked, or unreadable: there is then no way back). */
function readRecord<T>(storage: Pick<Storage, "getItem">, key: string, valid: (value: unknown) => value is T): T | null {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) ?? "null");
    return valid(value) ? value : null;
  } catch { /* storage blocked or the record unreadable: no way back */ return null; }
}
const readVisit = <T>(key: string, valid: (value: unknown) => value is T) => readRecord(visitStorage, key, valid);

/** Whether the player who is in has `resultId` in their filing ledger. */
const isFiledHere = (resultId: string) =>
  (readRecord(saveStorage, FILED_LEDGER_KEY, Array.isArray) ?? []).some((entry) => isRecord(entry) && entry.resultId === resultId);

/** The launch that opens a finished save's result on the mat: no K.O. beat, the payroll read from what was filed. */
export function finishedResultLaunch(saved: SavedSession): LaunchRequest {
  const { setup } = saved;
  return {
    resultOnly: true,
    mode: setup.mode, fighterId: setup.fighters[0], opponentId: setup.fighters[1] ?? setup.fighters[0],
    ...(setup.rosters ? { team: setup.rosters[0], opponentTeam: setup.rosters[1] } : {}),
    ...(setup.characterCards ? { characterCards: setup.characterCards } : {}),
    // An ordinary match has no event; its rematch then starts a new Quick Duel as usual.
    seed: setup.seed, table: setup.table ?? {}, difficulty: setup.difficulty ?? "certified",
    ...(setup.event ? { event: setup.event, restore: saved } : { restore: saved }),
  };
}

/** Keep the result on screen (its finished save, filed as `resultId`) for this visit; the returned call forgets it. */
export function keepShownResult(saved: SavedSession, resultId: string, now = Date.now()): () => void {
  const shown: Shown = { saved, resultId, owner: recordsOwner(), at: now };
  tryWrite(visitStorage, SHOWN_KEY, JSON.stringify(shown)); // storage blocked: a reload lands on setup, as before
  return () => tryRemove(visitStorage, SHOWN_KEY);
}

/**
 * What the result screen keeps while it is up: a result filed for this player (a match between friends files nothing).
 * The returned call forgets it, when the result goes; nothing kept, nothing to forget.
 */
export function keepShownFor({ saved, filed, friendly }: { saved?: SavedSession | null; filed?: { resultId: string } | null; friendly?: boolean }) {
  return saved && filed && !friendly ? keepShownResult(saved, filed.resultId) : undefined;
}

/**
 * At boot: the result that was on screen when the tab reloaded is queued to open again, once, if the tab came back to a
 * play address (another address drops it), the same player is in (a sign-out or an account switch reloads the tab),
 * its filing is still in their ledger and it was kept within the visit's day. True when it was queued.
 */
export function reopenShownResult(hash = window.location.hash, now = Date.now()): boolean {
  const shown = readVisit(SHOWN_KEY, isShown);
  tryRemove(visitStorage, SHOWN_KEY);
  if (!shown || parseRoute(hash).page !== "playtest") return false;
  const age = now - shown.at;
  if (shown.owner !== recordsOwner() || age < 0 || age >= SHOWN_MAX_AGE_MS || !isFiledHere(shown.resultId)) return false;
  queueLaunch(finishedResultLaunch(shown.saved));
  return true;
}

/** reopenShownResult for boot: a kept record can never stop the game from starting; a failure is named, not thrown. */
export function reopenShownResultSafely(reopen: () => boolean = () => reopenShownResult()): boolean {
  try {
    return reopen();
  } catch (error) {
    softFailure("result-reopen", error);
    return false;
  }
}

/** Keep the result's finished save for its replay code, just before the replay page opens. */
export function keepResultFor(code: string, saved: SavedSession, move = 0) {
  forgetReplayPractice();
  tryWrite(visitStorage, KEY, JSON.stringify({ code, saved, move } satisfies Kept)); // storage blocked: no way back, as before
}

/** The finished save whose result opened this replay, or null (a replay opened from the archive or a shared link). */
export function resultFor(code: string | undefined): SavedSession | null {
  return keptResult(code)?.saved ?? null;
}

function keptResult(code: string | undefined): Kept | null {
  if (!code) return null;
  const kept = readVisit(KEY, (value): value is Kept => isRecord(value) && isFinishedSave(value.saved));
  return kept?.code === code ? kept : null;
}

/** The way back was taken (or is no longer wanted). */
export function forgetResult() {
  tryRemove(visitStorage, KEY);
}

/** Keep the exact replay cursor while its detached practice completes. */
export function keepReplayPractice(code: string, move: number, redoId: string) {
  tryWrite(visitStorage, REPLAY_PRACTICE_KEY, JSON.stringify({ code, move, redoId } satisfies ReplayPractice)); // visit storage is optional
}

export function forgetReplayPractice() {
  tryRemove(visitStorage, REPLAY_PRACTICE_KEY); // visit storage is optional
}

const isReplayPractice = (entry: unknown): entry is ReplayPractice =>
  isRecord(entry) && typeof entry.code === "string" && Number.isSafeInteger(entry.move) && (entry.move as number) >= 0 && typeof entry.redoId === "string";

function replayPractice(): ReplayPractice | null {
  return readVisit(REPLAY_PRACTICE_KEY, isReplayPractice);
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
