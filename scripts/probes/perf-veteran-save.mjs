// A veteran's career for the load audit (scripts/measure/perf-audit.mjs): Clearance Level at the top of the track, so every
// mode is open and each route shows its real page, not its lock. Prints { key, value } for localStorage.
// Run with: node --experimental-strip-types scripts/probes/perf-veteran-save.mjs
import { economy, crc32, normalizeState, CAREER_KEY } from "../../app/career/career.ts";

let state = economy.newCareer({ profileId: "perf-audit", createdAt: "2026-12-01T00:00:00.000Z", rngSeed: 7 });
const top = economy.levels.at(-1);
state = normalizeState({ ...state, merit: top.meritTotal, claimedLevels: economy.levels.map((entry) => entry.level), levelFloor: top.level, curveRevision: economy.curveRevision });
console.log(JSON.stringify({ key: CAREER_KEY, value: JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state }) }));
