// "Closed it yourself" (proposal 7, "Finish it"; app/ladder/ladder-finish-it.tsx): the matches taken over by Finish it
// this visit, by match id, so the result page can stamp a knockout you land there. Tiny and framework-free, so the
// result page reads it without loading the Ladder's prompt. Visit memory only: a reload mid-bout forgets it.
const armed = new Set<string>();

/** Finish it was pressed on this match: a knockout landed by hand there earns the stamp. */
export const armFinish = (matchId: string) => { armed.add(matchId); };

/** Whether this finished match was closed by your own hand after Finish it: you won, and your play was the last one. */
export const closedItYourself = (matchId: string, won: boolean, lastPlayByHand: boolean) => won && lastPlayByHand && armed.has(matchId);
