// Where the Ladder chain's reel was left (lead, Dec 22): the shared reel-position record (app/mat/reel-position.ts, kept
// beat by beat on this device) in the Ladder's own scope, keyed by the run and the stop its bout is at. A reload, or an
// app the phone closed, brings the chain back to that bout's reel at its beat, with the seconds already watched and the
// fastest speed it ran at carried on: the level credit still counts only seconds seen, and a reel already hidden or
// skipped stays unwatched. Filing, taking over or stopping forgets it. Framework-free, so it is tested without React.
import { forgetReelPosition, forgetStaleReelPosition, keepReelPosition, reelPosition } from "../mat/reel-position.ts";
import type { ReelWatch } from "./ladder-reel-watch.ts";

/** The Ladder's scope in the shared reel-position record. */
export const LADDER_REELS = "ladder";

/** A chain bout's reel: the run and the stop the bout is at, the same bout whenever it is played again. */
export const chainReelKey = (run: { id: string; stop: number }) => `${run.id}:${run.stop}`;

/** The place of the chain reel on screen: where it starts, what it carries on, and when it is kept and forgotten. */
export function chainReelPlace() {
  let key: string | null = null;
  let earlier = 0;
  let seconds = 0;
  let from = -1;
  return {
    /** The beat the reel on screen opens at (-1: the bell). */
    initialBeat: () => from,
    /** A chain bout's reel starts: back at its kept beat, its watch so far carried on, or from the bell. */
    start(next: string, watch: ReelWatch, hidden: boolean) {
      key = next;
      forgetStaleReelPosition(LADDER_REELS, next);
      const kept = reelPosition(LADDER_REELS, next);
      earlier = kept?.watchedSeconds ?? 0;
      seconds = earlier;
      from = kept?.beat ?? -1;
      watch.start(hidden);
      // Hidden or skipped before the reload: the bout stays unwatched, whatever is seen after it.
      if (kept?.missed) watch.pageHidden();
      for (const [speed] of kept?.speedRuns ?? []) watch.pace(speed);
      if (kept) watch.played(earlier);
    },
    /** The reel reports its seconds on screen since it opened here: those seen before are added. */
    played(shown: number, watch: ReelWatch) {
      seconds = earlier + shown;
      watch.played(seconds);
    },
    /** Beat `index` of `last` is on screen: kept until the last, which the filing then forgets. */
    beat(index: number, last: number, watch: ReelWatch) {
      if (key && index < last) keepReelPosition(LADDER_REELS, { key, beat: index, speedRuns: [[watch.speed(), index + 1]], watchedSeconds: seconds, ...(watch.watched() ? {} : { missed: true }) });
    },
    /** The bout is filed, taken over, or the chain stopped: its place goes. */
    forget() {
      if (key) forgetReelPosition(LADDER_REELS, key);
      key = null;
      earlier = 0;
      seconds = 0;
      from = -1;
    },
  };
}
