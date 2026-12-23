// The Bosses V3 balance bands (stack review P6, docs/decisions/bosses-v3-p6.md): what the slow balance gate
// (tests/engine/boss-v3-balance.test.mjs) and the tuning report (scripts/measure/boss-v3-sim.mjs --bands) measure.
//   Balanced Auto    the agent the mat plays a Boss Blitz bout with (the owner plays on Auto); per fixed team, SEEDS seeds
//                    each; a fight's number is the median over the teams
//   memo off, Student  SEEDS seeds in all, the teams taking turns (seed s plays team s mod 4)
//   random ladder    also on 32 seeded random teams drawn from every fighter a player can own (24 seeds each), read
//                    as their 10th percentile and median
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
function summarise(rows, seeds) {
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

/** The ratchet (like npm run health): each check's miss may only shrink toward its band, on the side it was recorded
 * (`baseline`: { key: signed miss }). Crossing the band to miss on the other side is no progress (a Case that was too
 * hard must not become too easy), and a check missing from the baseline must hold. Returns every check that regressed. */
export function bandRegressions(report, baseline) {
  return bandChecks(report).filter((check) => {
    const recorded = baseline[check.key] ?? 0;
    return check.miss !== 0 && (Math.sign(check.miss) !== Math.sign(recorded) || Math.abs(check.miss) > Math.abs(recorded));
  }).map((check) => `${check.text}: misses by ${check.miss}, recorded ${baseline[check.key] ?? 0}`);
}

/** The misses to record as the ratchet's baseline: only the checks that miss, signed. */
export const bandBaseline = (report) => Object.fromEntries(bandChecks(report).filter((check) => check.miss !== 0).map((check) => [check.key, check.miss]));
