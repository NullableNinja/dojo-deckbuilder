// The speed log of a watched Story reel: how many beats were shown at each Ringside speed, in order, so a bout's level
// credit follows the time it was watched at each speed (earnRules.autoPlay.handRateWatchedBySpeed), not the fastest
// speed it ever ran at. Pure; the reel feeds it from its onSpeed and onBeat callbacks.

/** [speed, beats shown at it], in the order watched. */
export type SpeedRuns = [number, number][];

export type SpeedLog = {
  /** The player picked a new speed. */
  speed: (next: number) => void;
  /** The reel is on beat `index`: a step of one beat is a beat watched; a jump (Skip) is not. */
  beat: (index: number) => void;
  /** The log so far, without speeds no beat was shown at. */
  runs: () => SpeedRuns;
};

/** A new log at `initialSpeed`; `carried` is the log of the same reel before a reload, which it goes on from. */
export function createSpeedLog(initialSpeed: number, carried: SpeedRuns = []): SpeedLog {
  const log: SpeedRuns = [...carried.map(([speed, beats]): [number, number] => [speed, beats]), [initialSpeed, 0]];
  let shown: number | null = null;
  return {
    speed(next) {
      const current = log[log.length - 1];
      if (current[1] === 0) current[0] = next;
      else log.push([next, 0]);
    },
    beat(index) {
      if (shown !== null && index === shown + 1) log[log.length - 1][1] += 1;
      shown = index;
    },
    runs: () => log.filter(([, beats]) => beats > 0).map(([speed, beats]) => [speed, beats]),
  };
}
