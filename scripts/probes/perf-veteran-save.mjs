// A veteran's save for the load audit and the screenshot probes (scripts/measure/perf-audit.mjs veteranSave): Clearance
// Level at the top of the track, so every mode is open and each route shows its real page, not its lock. Plus the records
// a real veteran has (design study W1-06): Orientation Day done, and the last five days of Daily Bout results (today left
// open, so today's work still shows). Prints { key, value, more: [{ key, value }] } for localStorage.
// "Today" is the caller's clock, never this process's: a check that freezes the page at a date passes that date, or the
// save's "past" days can fall after the page's today (main went red on Jan 1, 2027: the days came from the real clock).
// Run with: node --experimental-strip-types scripts/probes/perf-veteran-save.mjs --at 2026-12-26T10:00:00
import { economy, crc32, normalizeState, CAREER_KEY } from "../../app/career/career.ts";
import { saveKey } from "../../app/platform/save-manifest.ts";
import { localDayNumber } from "../../app/today/local-day.ts";

let state = economy.newCareer({ profileId: "perf-audit", createdAt: "2026-12-01T00:00:00.000Z", rngSeed: 7 });
const top = economy.levels.at(-1);
state = normalizeState({ ...state, merit: top.meritTotal, claimedLevels: economy.levels.map((entry) => entry.level), levelFloor: top.level, curveRevision: economy.curveRevision });

const at = process.argv[process.argv.indexOf("--at") + 1];
if (!process.argv.includes("--at") || !at || Number.isNaN(new Date(at).getTime())) throw new Error("usage: perf-veteran-save.mjs --at <the page's date and time, e.g. 2026-12-26T10:00:00>");
const today = localDayNumber(new Date(at).getTime());
const pastDays = [5, 4, 3, 2, 1].map((back) => today - back);
const result = (day, index) => ({
  day, won: index !== 2, rounds: 4 + (index % 3), hpLeft: index !== 2 ? 6 + index : 0, opponentHpLeft: index !== 2 ? 0 : 5,
  strip: index !== 2 ? ["hit", "even", "hurt", "ko"] : ["hurt", "hit", "down"], biggestHit: 5 + index,
  fighterId: "DDB-CHR-CORE-030", opponentId: "DDB-CHR-CORE-001",
});
const more = [
  { key: saveKey("paper-fu-orientation-v1"), value: JSON.stringify({ completed: true, won: true }) },
  { key: saveKey("paper-fu-daily-v1"), value: JSON.stringify({ version: 1, results: Object.fromEntries(pastDays.map((day, index) => [day, result(day, index)])) }) },
];
console.log(JSON.stringify({ key: CAREER_KEY, value: JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state }), more }));
