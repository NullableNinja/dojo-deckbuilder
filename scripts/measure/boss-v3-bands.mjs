// The Bosses V3 balance bands (stack review P6, docs/decisions/bosses-v3-p6.md): what the slow balance gate
// (tests/engine/boss-v3-balance.test.mjs) and the tuning report (scripts/measure/boss-v3-sim.mjs --bands) measure.
//   Balanced Auto    the agent the mat plays a Boss Blitz bout with (the owner plays on Auto); per fixed team, SEEDS seeds
//                    each; a fight's number is the median over the teams
//   memo off         SEEDS seeds in all, the teams taking turns (seed s plays team s mod 4)
//   Student          STUDENT_SEEDS seeds in all, the teams taking turns: the one judgement that rolls (see below)
//   random ladder    also on 32 seeded random teams drawn from every fighter a player can own (24 seeds each), read
//                    as their 10th percentile and median
//   Regional Manager every ISO week of 2027 for every team, dealt as the review deals it (week seed, Equipment)
// Fights run on worker threads (scripts/measure/boss-v3-band-worker.mjs), so the gate costs minutes, not an hour.
// Deterministic: fixed seeds and teams give the same numbers on every machine and every worker count.
//
// The bot's rolls (engine/bots/difficulty-reading.mjs chance) are keyed on the match's event count, so a change that
// adds one event anywhere deals a fight's later rolls anew. Student rolls the most: re-keyed five ways, a Student number
// at 96 seeds moved with an SD of 3.3 points (ranges up to 12), while Certified Auto came out identical (#606). Balanced
// Auto, the agent the gate measures since #557, rolls a little too: its checks that miss recorded spreads of 0.5 to
// 1.0 points (the batch's re-record). So the Student checks read more seeds,
// and the recorder measures every check's noise: it plays the whole measurement again with its rolls dealt anew
// (ROLL_KEYS, a policy's rollKey) and keeps each check's mean miss and its spread. A check that records any spread may
// move by its allowance from its recorded miss: three times its spread, at least 1 point, at most NOISE_CAP. One whose
// rolls change nothing records none and stays exact, and so does one that holds in the plain run, however a re-dealt run
// lands (it is recorded as holding and must hold). The cap keeps a 5-point regression failing: re-dealt runs move the
// Student checks together (one run moved six of eight down at once), and 4.5 points held all six. The allowance scales
// with the evidence below the cap (Bosses V3 batch, code desk), so a check that barely rolls (Balanced Auto's, spread
// 0.5 to 1.0) may not pass a value worse than the miss main recorded for it.
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { Rng } from "../../engine/rng.mjs";
import { caseEncountersV3, drawLadderV3, V3_CASES, V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";

export const SEEDS = 96;
/** Seeds for the Student checks, the one judgement that rolls: five times the rest, so its noise averages down. */
export const STUDENT_SEEDS = 480;
/** The recorder's re-dealt runs: each plays the whole measurement with every judgement's rolls keyed anew. */
export const ROLL_KEYS = Object.freeze(Array.from({ length: 8 }, (_, at) => `noise-${at + 1}`));
/** How far a noisy check may move from its recorded miss: under 5, so a real 5-point regression still fails. */
export const NOISE_CAP = 4.5;
/** Four fixed teams by stat shape (never by who they are): defensive, heavy hitters, even, fast and fragile. */
export const TEAMS = Object.freeze([
  ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"],
  ["DDB-CHR-CORE-012", "DDB-CHR-CORE-018", "DDB-CHR-CORE-035"],
  ["DDB-CHR-CORE-004", "DDB-CHR-CORE-005", "DDB-CHR-CORE-016"],
  ["DDB-CHR-CORE-009", "DDB-CHR-CORE-013", "DDB-CHR-CORE-023"],
]);
/** [low, high] for Balanced Auto and the Student floor, per tier (stack review P6); the ladder also has a floor for every
 * fixed team, so no team reads as "this team can't win". */
export const BANDS = Object.freeze({
  rival: { auto: [85, 92], student: 70 },
  "mini-boss": { auto: [68, 78], student: 45 },
  "final-boss": { auto: [52, 62], student: 30 },
  // Lead decision (i), revised Dec 22: what players field is measured on random teams from every ownable fighter. Their
  // 10th percentile and median are spread about 26 points apart whatever the content does, so the median band is 50-60
  // with the 10th percentile at 20+. The fixed teams include an all-DEF-2 stress team, which must only "win sometimes".
  // With the coach's call between stages (docs/decisions/bosses-v3-coaching.md C-7), the fixed teams' median band is
  // the player teams' median band: the two must agree.
  ladder: { auto: [50, 60], teamFloor: 5, playerTeams: { p10: 20, median: [50, 60] }, student: 15 },
  // An Auto watcher never meets a Final Boss it clears less than 40% of the time (lead revision, Dec 22).
  finalFloor: 40,
  case: { auto: [30, 40], spread: 10 },
  memo: { gain: 5, bosses: 6, memoOffFloor: 25 },
  raid: { median: [60, 90], over120: [10, 25], fullKill: 2 },
});
/** Random player-like teams for the ladder: how many, and the seeds each plays. */
export const PLAYER_TEAMS = { count: 32, seeds: 24 };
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
function jobsFor(seeds, studentSeeds, fighters, rollKey) {
  const jobs = [];
  const add = (row, column, job) => jobs.push({ row, column, job: rollKey ? { ...job, rollKey } : job });
  const perTeam = (row, encountersFor, judgement = "auto") => TEAMS.forEach((team, index) => seedsOf(seeds).forEach((seed) => add(row, `${judgement}:${index}`, { kind: "fight", encounters: encountersFor(seed), team, seed, judgement })));
  const pooled = (row, encountersFor, judgement, count = seeds) => seedsOf(count).forEach((seed) => add(row, judgement, { kind: "fight", encounters: encountersFor(seed), team: teamFor(seed), seed, judgement }));
  for (const encounter of V3_ENCOUNTERS) {
    perTeam(encounter.id, () => [encounter]);
    pooled(encounter.id, () => [encounter], "memoOff");
    pooled(encounter.id, () => [encounter], "student", studentSeeds);
  }
  const ladder = (seed) => drawLadderV3(new Rng(seed));
  perTeam("ladder", ladder);
  pooled("ladder", ladder, "student", studentSeeds);
  for (let index = 0; index < PLAYER_TEAMS.count; index += 1) {
    const team = randomTeam(fighters, 1000 + index);
    seedsOf(PLAYER_TEAMS.seeds).forEach((seed) => add("ladder", `player:${index}`, { kind: "fight", encounters: ladder(seed), team, seed, judgement: "auto" }));
  }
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
function summarise(rows, seeds, studentSeeds) {
  const roster = V3_ENCOUNTERS.map((encounter) => {
    const columns = rows[encounter.id];
    const byTeam = autoByTeam(columns);
    return { id: encounter.id, stage: encounter.stage, auto: median(byTeam), byTeam, memoOff: percent(columns.memoOff), student: percent(columns.student) };
  });
  const ladderTeams = autoByTeam(rows.ladder);
  const players = Array.from({ length: PLAYER_TEAMS.count }, (_, index) => percent(rows.ladder[`player:${index}`])).sort((left, right) => left - right);
  const playerTeams = { p10: players[Math.floor(players.length / 10)], median: median(players), p90: players[Math.ceil(players.length * 0.9) - 1], lowest: players[0] };
  const ladder = { auto: median(ladderTeams), byTeam: ladderTeams, playerTeams, student: percent(rows.ladder.student) };
  const cases = V3_CASES.map((entry) => ({ id: entry.id, auto: percent(rows[`case ${entry.id}`].auto) }));
  const damage = rows.raid.auto.map((run) => run.damage);
  const raid = { samples: damage.length, median: median(damage), over120: Math.round((100 * damage.filter((value) => value >= 120).length) / damage.length), fullKill: Math.round((1000 * rows.raid.auto.filter((run) => run.won).length) / damage.length) / 10, max: Math.max(...damage) };
  return { seeds, studentSeeds, teams: TEAMS, roster, ladder, cases, raid };
}

/** Measure every band: seeds per team (default SEEDS), Student seeds (default STUDENT_SEEDS), on `workers` threads;
 * `rollKey` deals every judgement's rolls anew (the recorder's noise runs). */
export async function measureBands({ seeds = SEEDS, studentSeeds = STUDENT_SEEDS, workers, rollKey } = {}) {
  const data = await loadSecondPrintingGameData();
  const fighters = data.cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  const jobs = jobsFor(seeds, studentSeeds, fighters, rollKey);
  return summarise(grouped(jobs, await runOnWorkers(jobs, workers)), seeds, studentSeeds);
}

/** Clear rates (%) for keyed fights on the worker pool: `fights` maps a key to its jobs ({ encounters, team, seed,
 * judgement }); resolves to { key: rate }. For a measurement outside the bands, such as the flat-curve check. */
export async function clearRates(fights, workers) {
  const jobs = Object.entries(fights).flatMap(([row, list]) => list.map((job) => ({ row, column: "runs", job: { kind: "fight", ...job } })));
  const rows = grouped(jobs, await runOnWorkers(jobs, workers));
  return Object.fromEntries(Object.entries(rows).map(([row, columns]) => [row, percent(columns.runs)]));
}

/** How far a value misses, with its side: negative under a band or floor, positive over a band or ceiling, 0 inside. */
const outside = (value, [low, high]) => (value < low ? value - low : value > high ? value - high : 0);
const under = (value, floor) => Math.min(0, value - floor);
const over = (value, ceiling) => Math.max(0, value - ceiling);

/** Each Boss's checks: Auto in its tier's band, the Student floor, the memo-off floor. */
function rosterChecks(report) {
  return report.roster.flatMap((row) => {
    const band = BANDS[row.stage];
    return [
      { key: `${row.id} auto`, miss: outside(row.auto, band.auto), text: `${row.id}: Auto ${row.auto}% (band ${band.auto.join("-")}; teams ${row.byTeam.join(", ")})` },
      { key: `${row.id} student`, miss: under(row.student, band.student), text: `${row.id}: Student ${row.student}% (floor ${band.student})` },
      ...(row.stage === "final-boss" ? [{ key: `${row.id} final floor`, miss: under(row.auto, BANDS.finalFloor), text: `${row.id}: Auto ${row.auto}% (a Final never under ${BANDS.finalFloor})` }] : []),
      { key: `${row.id} memo off`, miss: under(row.memoOff, BANDS.memo.memoOffFloor), text: `${row.id}: memo off ${row.memoOff}% (floor ${BANDS.memo.memoOffFloor})` },
    ];
  });
}

/** The ladders', the Cases' and the Regional Manager's checks, and the memo gain over the roster. */
function runChecks(report) {
  const { ladder, cases, raid } = report;
  const gains = report.roster.filter((row) => row.auto - row.memoOff >= BANDS.memo.gain).length;
  const spread = Math.max(...cases.map((entry) => entry.auto)) - Math.min(...cases.map((entry) => entry.auto));
  return [
    { key: "memo gain", miss: under(gains, BANDS.memo.bosses), text: `reading the memo gains ${BANDS.memo.gain}+ points on ${gains} of ${report.roster.length} Bosses (need ${BANDS.memo.bosses})` },
    { key: "ladder auto", miss: outside(ladder.auto, BANDS.ladder.auto), text: `random ladder: Auto ${ladder.auto}% (band ${BANDS.ladder.auto.join("-")}; teams ${ladder.byTeam.join(", ")})` },
    ...ladder.byTeam.map((rate, index) => ({ key: `ladder team ${index + 1}`, miss: under(rate, BANDS.ladder.teamFloor), text: `random ladder, team ${index + 1} (${TEAMS[index].join(" ")}): Auto ${rate}% (floor ${BANDS.ladder.teamFloor})` })),
    { key: "ladder player teams p10", miss: under(ladder.playerTeams.p10, BANDS.ladder.playerTeams.p10), text: `random ladder, player-like teams: 10th percentile ${ladder.playerTeams.p10}% (floor ${BANDS.ladder.playerTeams.p10})` },
    { key: "ladder player teams median", miss: outside(ladder.playerTeams.median, BANDS.ladder.playerTeams.median), text: `random ladder, player-like teams: median ${ladder.playerTeams.median}% (band ${BANDS.ladder.playerTeams.median.join("-")})` },
    { key: "ladder student", miss: under(ladder.student, BANDS.ladder.student), text: `random ladder: Student ${ladder.student}% (floor ${BANDS.ladder.student})` },
    ...cases.map((entry) => ({ key: `case ${entry.id}`, miss: outside(entry.auto, BANDS.case.auto), text: `case ${entry.id}: Auto ${entry.auto}% (band ${BANDS.case.auto.join("-")})` })),
    { key: "case spread", miss: over(spread, BANDS.case.spread), text: `the Cases spread ${spread} points (at most ${BANDS.case.spread})` },
    { key: "raid median", miss: outside(raid.median, BANDS.raid.median), text: `Regional Manager: median damage ${raid.median} (band ${BANDS.raid.median.join("-")})` },
    { key: "raid 120+", miss: outside(raid.over120, BANDS.raid.over120), text: `Regional Manager: 120+ damage in ${raid.over120}% of weeks (band ${BANDS.raid.over120.join("-")})` },
    { key: "raid full kill", miss: over(raid.fullKill, BANDS.raid.fullKill), text: `Regional Manager: a full kill in ${raid.fullKill}% of weeks (at most ${BANDS.raid.fullKill})` },
  ];
}

/** Every band check with how far it misses, signed (0 when it holds): { key, miss, text }. */
export const bandChecks = (report) => [...rosterChecks(report), ...runChecks(report)];

/** Every band the measurement misses (empty when all hold), each as one readable line. */
export const bandProblems = (report) => bandChecks(report).filter((check) => check.miss !== 0).map((check) => check.text);

/** How far a check may move from its recorded miss before it counts as a regression: for a check that recorded a
 * spread over the re-dealt runs (`noise`, its SD), three times that spread, at least 1 point and at most NOISE_CAP, to
 * the tenth; 0 for an exact one. */
export const allowance = (noise) => (noise > 0 ? Math.min(NOISE_CAP, Math.max(1, Math.ceil(3 * noise * 10) / 10)) : 0);

/** The ratchet (like npm run health): each check's miss may only shrink toward its band, on the side it was recorded
 * (`baseline`: { misses: { key: signed miss }, noise?: { key: SD } }). Crossing the band to miss on the other side is
 * no progress (a Case that was too hard must not become too easy), and a check missing from the baseline must hold.
 * A check may move within its allowance: a move its rolls alone could make is not a regression. Returns every check
 * that regressed. */
export function bandRegressions(report, { misses, noise = {} }) {
  return bandChecks(report).filter((check) => {
    const recorded = misses[check.key] ?? 0;
    if (check.miss === 0) return false;
    if (recorded !== 0 && Math.sign(check.miss) !== Math.sign(recorded) && Math.abs(check.miss) > allowance(noise[check.key])) return true;
    return Math.abs(check.miss) > Math.abs(recorded) + allowance(noise[check.key]);
  }).map((check) => `${check.text}: misses by ${check.miss}, recorded ${misses[check.key] ?? 0}${noise[check.key] ? ` (allowed ${allowance(noise[check.key])})` : ""}`);
}

/** The baseline to record from the plain report and its re-dealt runs: for each check that misses in the plain run,
 * its mean miss over them all and the spread of that miss where it is not 0 (sample SD, to 0.1 point). A check that
 * holds in the plain run is left out, so it stays exact (must hold) even when a re-dealt run misses. */
export function bandBaseline(report, redealt = []) {
  const runs = [report, ...redealt].map((each) => Object.fromEntries(bandChecks(each).map((check) => [check.key, check.miss])));
  const keys = Object.keys(runs[0]).filter((key) => runs[0][key] !== 0);
  const tenth = (value) => Math.round(value * 10) / 10;
  const misses = {}, noise = {};
  for (const key of keys) {
    const values = runs.map((run) => run[key]);
    const mean = values.reduce((total, value) => total + value, 0) / values.length;
    const spread = values.length > 1 ? Math.sqrt(values.reduce((total, value) => total + (value - mean) ** 2, 0) / (values.length - 1)) : 0;
    misses[key] = tenth(mean);
    if (tenth(spread) > 0) noise[key] = tenth(spread);
  }
  return { misses, noise };
}
