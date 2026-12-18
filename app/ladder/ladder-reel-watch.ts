// Whether the Ladder reel on screen was watched (app/ladder/ladder-auto-battle.ts): a reel that played on screen to its
// end files as ladder-watched (never charged, counted in full; owner, Dec 17); one skipped (Skip, Escape) or played
// while the page was hidden files as ladder-auto, on the Ladder's Timesheet room. Pure, so it is testable without React.

export type ReelWatch = { start(): void; skip(): void; pageHidden(): void; watched(): boolean };

export function reelWatch(): ReelWatch {
  let missed = false;
  return {
    start() { missed = false; },
    skip() { missed = true; },
    pageHidden() { missed = true; },
    watched: () => !missed,
  };
}
