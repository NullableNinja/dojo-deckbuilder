// The Bosses V3 balance bands (stack review P6, docs/decisions/bosses-v3-p6.md): what the slow balance gate
// (tests/engine/boss-v3-balance.test.mjs) and the tuning report (scripts/measure/boss-v3-sim.mjs --bands) measure.
//   Certified Auto   per fixed team, SEEDS seeds each; a fight's number is the median over the teams
//   memo off, Student  SEEDS seeds in all, the teams taking turns (seed s plays team s mod 4)
//   random ladder    also on seeded random teams drawn from every fighter a player can own
//   Regional Manager every ISO week of 2027 for every team, dealt as the review deals it (week seed, Equipment)
// Fights run on worker threads (scripts/measure/boss-v3-band-worker.mjs), so the gate costs minutes, not an hour.
// Deterministic: fixed seeds and teams give the same numbers on every machine and every worker count.
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { Rng } from "../../engine/rng.mjs";
import { caseEncountersV3, drawLadderV3, V3_CASES, V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";

export const SEEDS = 96;
/** Four fixed teams by stat shape (never by who they are): defensive, heavy hitters, even, fast and fragile. */
export const TEAMS = Object.freeze([
  ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"],
  ["DDB-CHR-CORE-012", "DDB-CHR-CORE-018", "DDB-CHR-CORE-035"],
  ["DDB-CHR-CORE-004", "DDB-CHR-CORE-005", "DDB-CHR-CORE-016"],
  ["DDB-CHR-CORE-009", "DDB-CHR-CORE-013", "DDB-CHR-CORE-023"],
]);
/** [low, high] for Certified Auto and the Student floor, per tier (stack review P6). */
export const BANDS = Object.freeze({
  rival: { auto: [85, 92], student: 70 },
  "mini-boss": { auto: [68, 78], student: 45 },
  "final-boss": { auto: [52, 62], student: 30 },
  ladder: { auto: [35, 45], randomTeams: 20, student: 15 },
  case: { auto: [30, 40], spread: 10 },
  memo: { gain: 5, bosses: 6, memoOffFloor: 25 },
  raid: { median: [60, 90], over120: [10, 25], fullKill: 2 },
});
export const RAID_WEEKS = Array.from({ length: 52 }, (_, at) => `2027-W${String(at + 1).padStart(2, "0")}`);

const percent = (runs) => Math.round((100 * runs.filter((run) => run.won).length) / Math.max(1, runs.length));
const median = (values) => { const sorted = [...values].sort((left, right) => left - right); const middle = sorted.length / 2; return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2; };
const seedsOf = (count) => Array.from({ length: count }, (_, at) => at + 1);
const teamFor = (seed) => TEAMS[seed % TEAMS.length];

/** A seeded random team of three from every fighter a player can own (the printing's fighters). */
function randomTeam(fighters, seed) {
  const rng = new Rng(seed * 7919 + 17);
  const pool = [...fighters];
  return Array.from({ length: 3 }, () => pool.splice(Math.floor(rng.next() * pool.length), 1)[0]);
}

/** Every job of the measurement, each tagged with the row and column it counts toward. */
function jobsFor(seeds, fighters) {
  const jobs = [];
  const add = (row, column, job) => jobs.push({ row, column, job });
  const perTeam = (row, encountersFor, judgement = "auto") => TEAMS.forEach((team, index) => seedsOf(seeds).forEach((seed) => add(row, `${judgement}:${index}`, { kind: "fight", encounters: encountersFor(seed), team, seed, judgement })));
  const pooled = (row, encountersFor, judgement) => seedsOf(seeds).forEach((seed) => add(row, judgement, { kind: "fight", encounters: encountersFor(seed), team: teamFor(seed), seed, judgement }));
  for (const encounter of V3_ENCOUNTERS) {
    perTeam(encounter.id, () => [encounter]);
    pooled(encounter.id, () => [encounter], "memoOff");
    pooled(encounter.id, () => [encounter], "student");
  }
  const ladder = (seed) => drawLadderV3(new Rng(seed));
  perTeam("ladder", ladder);
  pooled("ladder", ladder, "student");
  seedsOf(seeds).forEach((seed) => add("ladder", "randomTeams", { kind: "fight", encounters: ladder(seed), team: randomTeam(fighters, seed), seed, judgement: "auto" }));
  for (const entry of V3_CASES) pooled(`case ${entry.id}`, () => caseEncountersV3(entry.id), "auto");
  for (const week of RAID_WEEKS) TEAMS.forEach((team) => add("raid", "auto", { kind: "raid", week, team, judgement: "auto" }));
  return jobs;
}

/** Runs the jobs on a pool of worker threads; resolves to their results in job order. */
function runOnWorkers(jobs, workers = availableParallelism()) {
  const results = new Array(jobs.length);
  let next = 0; let done = 0;
  return new Promise((resolve, reject) => {
    const pool = Array.from({ length: Math.min(workers, jobs.length) }, () => new Worker(new URL("./boss-v3-band-worker.mjs", import.meta.url)));
    const feed = (worker) => { if (next < jobs.length) { const id = next; next += 1; worker.postMessage({ id, job: jobs[id].job }); } };
    for (const worker of pool) {
      worker.on("message", ({ id, result }) => {
        results[id] = result; done += 1;
        if (done === jobs.length) { Promise.all(pool.map((each) => each.terminate())).then(() => resolve(results)); return; }
        feed(worker);
      });
      worker.on("error", (error) => { Promise.all(pool.map((each) => each.terminate())).finally(() => reject(error)); });
      feed(worker);
    }
  });
}

/** The results grouped as { row: { column: [result, ...] } }. */
function grouped(jobs, results) {
  const rows = {};
  jobs.forEach(({ row, column }, at) => { ((rows[row] ??= {})[column] ??= []).push(results[at]); });
  return rows;
}

const autoByTeam = (columns) => TEAMS.map((_, index) => percent(columns[`auto:${index}`]));

/** The measurement, read into the numbers the bands are written in. */
function summarise(rows, seeds) {
  const roster = V3_ENCOUNTERS.map((encounter) => {
    const columns = rows[encounter.id];
    const byTeam = autoByTeam(columns);
    return { id: encounter.id, stage: encounter.stage, auto: median(byTeam), byTeam, memoOff: percent(columns.memoOff), student: percent(columns.student) };
  });
  const ladderTeams = autoByTeam(rows.ladder);
  const ladder = { auto: median(ladderTeams), byTeam: ladderTeams, randomTeams: percent(rows.ladder.randomTeams), student: percent(rows.ladder.student) };
  const cases = V3_CASES.map((entry) => ({ id: entry.id, auto: percent(rows[`case ${entry.id}`].auto) }));
  const damage = rows.raid.auto.map((run) => run.damage);
  const raid = { samples: damage.length, median: median(damage), over120: Math.round((100 * damage.filter((value) => value >= 120).length) / damage.length), fullKill: Math.round((1000 * rows.raid.auto.filter((run) => run.won).length) / damage.length) / 10, max: Math.max(...damage) };
  return { seeds, teams: TEAMS, roster, ladder, cases, raid };
}

/** Measure every band: seeds per team (default SEEDS) on `workers` threads. */
export async function measureBands({ seeds = SEEDS, workers } = {}) {
  const data = await loadSecondPrintingGameData();
  const fighters = data.cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  const jobs = jobsFor(seeds, fighters);
  return summarise(grouped(jobs, await runOnWorkers(jobs, workers)), seeds);
}

/** Clear rates (%) for keyed fights on the worker pool: `fights` maps a key to its jobs ({ encounters, team, seed,
 * judgement }); resolves to { key: rate }. For a measurement outside the bands, such as the flat-curve check. */
export async function clearRates(fights, workers) {
  const jobs = Object.entries(fights).flatMap(([row, list]) => list.map((job) => ({ row, column: "runs", job: { kind: "fight", ...job } })));
  const rows = grouped(jobs, await runOnWorkers(jobs, workers));
  return Object.fromEntries(Object.entries(rows).map(([row, columns]) => [row, percent(columns.runs)]));
}

const outside = (value, [low, high]) => value < low || value > high;

/** Every band the measurement misses (empty when all hold), each as one readable line. */
export function bandProblems(report) {
  const problems = [];
  for (const row of report.roster) {
    const band = BANDS[row.stage];
    if (outside(row.auto, band.auto)) problems.push(`${row.id}: Auto ${row.auto}% (band ${band.auto.join("-")}; teams ${row.byTeam.join(", ")})`);
    if (row.student < band.student) problems.push(`${row.id}: Student ${row.student}% (floor ${band.student})`);
    if (row.memoOff < BANDS.memo.memoOffFloor) problems.push(`${row.id}: memo off ${row.memoOff}% (floor ${BANDS.memo.memoOffFloor})`);
  }
  const gains = report.roster.filter((row) => row.auto - row.memoOff >= BANDS.memo.gain).length;
  if (gains < BANDS.memo.bosses) problems.push(`reading the memo gains ${BANDS.memo.gain}+ points on ${gains} of ${report.roster.length} Bosses (need ${BANDS.memo.bosses})`);
  const { ladder, cases, raid } = report;
  if (outside(ladder.auto, BANDS.ladder.auto)) problems.push(`random ladder: Auto ${ladder.auto}% (band ${BANDS.ladder.auto.join("-")}; teams ${ladder.byTeam.join(", ")})`);
  if (ladder.randomTeams < BANDS.ladder.randomTeams) problems.push(`random ladder on random teams: ${ladder.randomTeams}% (floor ${BANDS.ladder.randomTeams})`);
  if (ladder.student < BANDS.ladder.student) problems.push(`random ladder: Student ${ladder.student}% (floor ${BANDS.ladder.student})`);
  for (const entry of cases) if (outside(entry.auto, BANDS.case.auto)) problems.push(`case ${entry.id}: Auto ${entry.auto}% (band ${BANDS.case.auto.join("-")})`);
  const spread = Math.max(...cases.map((entry) => entry.auto)) - Math.min(...cases.map((entry) => entry.auto));
  if (spread > BANDS.case.spread) problems.push(`the Cases spread ${spread} points (at most ${BANDS.case.spread})`);
  if (outside(raid.median, BANDS.raid.median)) problems.push(`Regional Manager: median damage ${raid.median} (band ${BANDS.raid.median.join("-")})`);
  if (outside(raid.over120, BANDS.raid.over120)) problems.push(`Regional Manager: 120+ damage in ${raid.over120}% of weeks (band ${BANDS.raid.over120.join("-")})`);
  if (raid.fullKill > BANDS.raid.fullKill) problems.push(`Regional Manager: a full kill in ${raid.fullKill}% of weeks (at most ${BANDS.raid.fullKill})`);
  return problems;
}
