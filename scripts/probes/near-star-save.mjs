// A career two Merit short of the highest Clearance Level below the top that grants a Gold Star, with Auntie Parry one
// match from her Bronze Seal: one Ladder win then moves every line of the reel's payoff beat (the seal, the Gold Star,
// the level bar; docs/decisions/gold-stars/reel-payoff.md). For the shell check (scripts/check/reel-payoff-still.mjs) and
// screenshots. Same shape as scripts/probes/perf-veteran-save.mjs: prints { key, value, more: [{ key, value }] }.
// Run with: node --experimental-strip-types scripts/probes/near-star-save.mjs
import { economy, crc32, normalizeState, CAREER_KEY, GOLD_STAR_REWARD } from "../../app/career/career.ts";
import { saveKey } from "../../app/platform/save-manifest.ts";

/** The fighter the check clocks in as (the Ladder's first in the list). */
export const NEAR_STAR_FIGHTER = "DDB-CHR-CORE-001";

const top = economy.levels.at(-1).level;
const target = economy.levels.filter((entry) => entry.level < top && entry.rewards.some((reward) => reward.kind === GOLD_STAR_REWARD)).at(-1);
let state = economy.newCareer({ profileId: "near-star", createdAt: "2026-12-01T00:00:00.000Z", rngSeed: 7 });
state = normalizeState({ ...state, merit: target.meritTotal - 2, claimedLevels: economy.levels.filter((entry) => entry.level < target.level).map((entry) => entry.level), levelFloor: target.level - 1, curveRevision: economy.curveRevision });
const personnel = { version: 2, filed: ["near-star-a", "near-star-b"], fighters: { [NEAR_STAR_FIGHTER]: { matches: 2, wins: 1, damage: 30, biggest: 6, fastestWin: 9, cards: {}, lastPlayed: "2026-12-20T10:00:00.000Z", payGrade: 0 } } };
const more = [
  { key: saveKey("paper-fu-orientation-v1"), value: JSON.stringify({ completed: true, won: true }) },
  { key: saveKey("paper-fu-personnel-v1"), value: JSON.stringify(personnel) },
];
console.log(JSON.stringify({ key: CAREER_KEY, value: JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state }), more }));
