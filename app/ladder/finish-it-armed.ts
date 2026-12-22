// "Closed it yourself" (proposal 7, "Finish it"; app/ladder/ladder-finish-it.tsx): the matches taken over by Finish it
// this visit, by match id, so the result page can stamp a knockout you land there. Tiny and framework-free, so the
// result page reads it without loading the Ladder's prompt. Visit memory only: a reload mid-bout forgets it.
const armed = new Set<string>();

/** Finish it was pressed on this match: a knockout landed by hand there earns the stamp. */
export const armFinish = (matchId: string) => { armed.add(matchId); };

/** A decision's mark as the bout session keeps it (engine/bout/session.mjs markFor): whose it was, and whether Auto made it. */
type PlayMark = { seat: number; auto: boolean };

/**
 * Whether this finished match was closed by your own hand after Finish it: you won, and your seat's last play was made
 * by hand. Your seat's, not the match's last mark: that is often the rival's answer to your finishing strike.
 */
export function closedItYourself(matchId: string, won: boolean, marks: readonly PlayMark[], seat: number) {
  const finishingPlay = [...marks].reverse().find((mark) => mark.seat === seat);
  return won && finishingPlay?.auto === false && armed.has(matchId);
}
