// Whether the Ladder reel on screen was watched, and how fast (app/ladder/ladder-auto-battle.ts). A reel that played on
// screen to its last beat files as a watched reel, counted by the seconds it played against its 1x length
// (engine/economy/watched-source.mjs: watching never out-levels playing per minute); one skipped (Skip, Escape) or played while the page was hidden,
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
  /** Whether its last beat has played. */
  finished(): boolean;
  /** The fastest speed the reel played at, 1 when it never sped up. */
  speed(): number;
  /** The reel reports the seconds it has played on screen (BoutReelDialog onWatched): Step's waits and Skip left out. */
  played(seconds: number): void;
  /** Seconds the reel played on screen as it reported them; before any report, from its start to its last beat (or now). */
  seconds(): number;
};

/** `now`: a clock in milliseconds (the page's; a test passes its own). */
export function reelWatch(now: () => number = () => Date.now()): ReelWatch {
  let missed = false;
  let done = false;
  let fastest = 1;
  let startedAt = now();
  let endedAt: number | null = null;
  let reported: number | null = null;
  const miss = () => { if (!done) missed = true; };
  return {
    start(hidden = false) { missed = hidden; done = false; fastest = 1; startedAt = now(); endedAt = null; reported = null; },
    skip: miss,
    pageHidden: miss,
    pace(speed) { if (!done && speed > fastest) fastest = speed; },
    finish() { if (!done) endedAt = now(); done = true; },
    watched: () => !missed,
    finished: () => done,
    speed: () => fastest,
    played(seconds) { if (!done) reported = seconds; },
    seconds: () => reported ?? ((endedAt ?? now()) - startedAt) / 1000,
  };
}
