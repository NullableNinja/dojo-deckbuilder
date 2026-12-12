// Undo and Redo for the Card Forge's art desk: a bounded history of earlier states, held in page state. Pure data, so
// Node can test it. A run of edits that share a `mergeKey` (one drag, or nudging the same layer again and again) is one
// step, so a single Undo takes back a whole gesture rather than each pixel of it.

export const HISTORY_LIMIT = 30;

export type History<T> = { past: T[]; future: T[]; mergeKey: string | null };

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], mergeKey: null });

/** Note that the state is about to change from `before`. A new edit clears what Redo could bring back. */
export function recordEdit<T>(history: History<T>, before: T, mergeKey: string | null = null): History<T> {
  if (mergeKey !== null && mergeKey === history.mergeKey) return { ...history, future: [] };
  return { past: [...history.past, before].slice(-HISTORY_LIMIT), future: [], mergeKey };
}

/** Step back: the state to show and the history after it, or null when there is nothing to undo. */
export function undoEdit<T>(history: History<T>, present: T): { history: History<T>; state: T } | null {
  const state = history.past.at(-1);
  if (state === undefined) return null;
  return { state, history: { past: history.past.slice(0, -1), future: [present, ...history.future], mergeKey: null } };
}

/** Step forward again after an Undo, or null when there is nothing to redo. */
export function redoEdit<T>(history: History<T>, present: T): { history: History<T>; state: T } | null {
  const [state, ...future] = history.future;
  if (state === undefined) return null;
  return { state, history: { past: [...history.past, present].slice(-HISTORY_LIMIT), future, mergeKey: null } };
}
