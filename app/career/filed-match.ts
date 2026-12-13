// Whether the career itself filed a match as won: its receipt, under the match's own id (matchIdFor), says "win". Pay
// that hangs on a bout's result (a Temp contract hire) reads this, never only the finished-bouts note a page left,
// which lives in storage the player can edit.
import { careerStore, matchIdFor, type CareerSnapshot } from "./career.ts";

export function filedWin(setup: { mode: string; seed: number; fighters: string[] }, snapshot: CareerSnapshot = careerStore.get()): boolean {
  return filedWinById(matchIdFor(setup), snapshot);
}

/** Whether the career filed the match `id` as won. */
export const filedWinById = (id: string, snapshot: CareerSnapshot = careerStore.get()) =>
  Boolean(snapshot.state?.receipts.some((receipt) => receipt.matchId === id && receipt.result === "win"));

/**
 * Whether a noted bout's win is on the career's record. The note names the match it was filed as (a bout started over
 * is reshuffled, so its seed is not the one the mode dealt): that id must be this bout's mode and fighters, and the
 * career's receipt for it a win. A note without an id is checked against the dealt seed.
 */
export function boutWinFiled(noted: { matchId?: string }, setup: { mode: string; seed: number; fighters: string[] }, snapshot: CareerSnapshot = careerStore.get()): boolean {
  if (!noted.matchId) return filedWin(setup, snapshot);
  const [mode, seed, fighters] = noted.matchId.split(":");
  return mode === setup.mode && /^\d+$/.test(seed ?? "") && fighters === setup.fighters.join("+") && filedWinById(noted.matchId, snapshot);
}
