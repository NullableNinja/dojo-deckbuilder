// What the Collection's Unlocks tab calls "next": the first fighter or Boss on the level track the player can still be
// cleared for. A fighter whose card is still being written (`comingSoon`) stays on the track as a silhouette but is
// never "next": no level clears it until its card ships, so naming its level would send a player who already holds
// that level after something they cannot get. Framework-free, so Node tests read it.

export type TrackUnlock = { level: number | null; owned: boolean; comingSoon?: boolean };

/** The first unlock not yet cleared whose card exists. */
export const nextUnlock = <T extends TrackUnlock>(unlocks: readonly T[]): T | undefined => unlocks.find((entry) => !entry.owned && !entry.comingSoon);

/** Unlocks reserved on the track whose cards are still being written. */
export const unlocksStillWritten = (unlocks: readonly TrackUnlock[]) => unlocks.filter((entry) => !entry.owned && entry.comingSoon).length;

/** The note under the Unlocks tab's label. */
export function unlocksTabNote(unlocks: readonly TrackUnlock[]): string {
  const next = nextUnlock(unlocks);
  if (next) return `Next at Level ${next.level}`;
  return unlocksStillWritten(unlocks) ? "More coming soon" : "All cleared";
}
