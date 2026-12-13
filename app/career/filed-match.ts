// Whether the career itself filed a match as won: its receipt, under the match's own id (matchIdFor), says "win". Pay
// that hangs on a bout's result (a Temp contract hire) reads this, never only the finished-bouts note a page left,
// which lives in storage the player can edit.
import { careerStore, matchIdFor, type CareerSnapshot } from "./career.ts";

export function filedWin(setup: { mode: string; seed: number; fighters: string[] }, snapshot: CareerSnapshot = careerStore.get()): boolean {
  const id = matchIdFor(setup);
  return Boolean(snapshot.state?.receipts.some((receipt) => receipt.matchId === id && receipt.result === "win"));
}
