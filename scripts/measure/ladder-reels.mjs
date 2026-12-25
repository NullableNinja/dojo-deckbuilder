// How long the Ladder's auto-battle reels play at 1x, as a seeded sample for the level-credit calibration
// (scripts/measure/auto-pacing-measure.mjs): the first stop's bout for each of 6 fighters on 12 seeds, timed the way the
// reel times itself (app/mat/reel-timing.ts reelPlannedSeconds). Pure and deterministic: the runs are dealt on a day
// passed in (the day's Building Notice changes the bouts), never on the clock, so a measure reads the same on any day.
import { autoBattle } from "../../app/ladder/ladder-bout.ts";
import { newRun } from "../../app/ladder/ladder-run.ts";
import { withEdition } from "../../app/play/editions.ts";
import { reelPlannedSeconds } from "../../app/mat/reel-timing.ts";
import { MEMOS, memoEventOn } from "../../engine/run/memo.mjs";

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-004", "DDB-CHR-CORE-006", "DDB-CHR-CORE-011", "DDB-CHR-CORE-020", "DDB-CHR-CORE-030"];
const SEEDS = 12;

/** The day the measures deal their Ladder runs on: the pacing measure's own first session day (auto-pacing-measure dayName(0)). */
export const REEL_SAMPLE_DAY = "2027-01-01";

const samples = new Map();
const DAY_MS = 86_400_000;

/**
 * One pinned day per Building Notice in the deck (engine/run/memo.mjs MEMOS): the first day from `from` on which each
 * notice is up, in deck order. Read from the notice data and its rotation, never from a notice's name or the clock.
 */
export function noticeDays({ from = REEL_SAMPLE_DAY, within = 120 } = {}) {
  const first = new Map();
  const start = Date.parse(`${from}T12:00:00.000Z`);
  for (let offset = 0; offset < within && first.size < MEMOS.length; offset += 1) {
    const day = new Date(start + offset * DAY_MS).toISOString().slice(0, 10);
    const id = memoEventOn(new Date(`${day}T12:00:00.000Z`))?.id;
    if (id && !first.has(id)) first.set(id, day);
  }
  return MEMOS.filter((memo) => first.has(memo.id)).map((memo) => ({ notice: memo.id, day: first.get(memo.id) }));
}

/** The sample's reel lengths at 1x on `day` (YYYY-MM-DD), in seconds, in a fixed order (fighter by fighter, seed by seed). */
export function ladderReelSeconds({ day = REEL_SAMPLE_DAY } = {}) {
  if (samples.has(day)) return samples.get(day);
  const startedAt = `${day}T12:00:00.000Z`;
  const sample = [];
  for (const fighter of FIGHTERS) for (let seed = 1; seed <= SEEDS; seed += 1) {
    const { reel } = autoBattle(newRun(fighter, seed, startedAt), { table: TABLE, names: String });
    sample.push(reelPlannedSeconds(reel.beats, reel.maxHp));
  }
  samples.set(day, sample);
  return sample;
}

/** The sample's spread: its mean, median, 10th and 90th percentiles. */
export function reelSpread(seconds = ladderReelSeconds()) {
  const sorted = [...seconds].sort((a, b) => a - b);
  const at = (share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  return { n: sorted.length, mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length, p10: at(0.1), median: at(0.5), p90: at(0.9) };
}
