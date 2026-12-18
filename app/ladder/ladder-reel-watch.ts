// Whether the Ladder reel on screen was watched, and how fast (app/ladder/ladder-auto-battle.ts). A reel that played on
// screen to its last beat files as ladder-watched, counted by the fastest speed it ran at (watchedBySpeed, so 2x counts
// half: watching never out-levels playing per minute); one skipped (Skip, Escape) or played while the page was hidden,
// including a page already hidden when it started, files as ladder-auto on the Ladder's Timesheet room (owner, Dec 17;
// lead review of PR #106). Once the last beat has played the verdict is final. Pure, so it is testable without React.

export type ReelWatch = {
  /** A new reel starts; `hidden` when the page is already hidden at that moment. */
  start(hidden?: boolean): void;
  skip(): void;
  pageHidden(): void;
  /** The reel's playing speed changed (its 2x toggle). */
  pace(speed: number): void;
  /** The last beat has played: nothing after it changes the verdict. */
  finish(): void;
  watched(): boolean;
  /** The fastest speed the reel played at, 1 when it never sped up. */
  speed(): number;
};

export function reelWatch(): ReelWatch {
  let missed = false;
  let done = false;
  let fastest = 1;
  const miss = () => { if (!done) missed = true; };
  return {
    start(hidden = false) { missed = hidden; done = false; fastest = 1; },
    skip: miss,
    pageHidden: miss,
    pace(speed) { if (!done && speed > fastest) fastest = speed; },
    finish() { done = true; },
    watched: () => !missed,
    speed: () => fastest,
  };
}
