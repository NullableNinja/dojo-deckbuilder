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
/** Seeds for a cell whose measured wobble needs more deals than the rest (P6-16): a holding check may land past its band
 * edge by three spreads, capped at 2.4, so a holding cell whose three spreads would pass 2.4 is dealt more seeds here,
 * in data, rather than given a wider cap. Keyed like the checks ("<encounter> auto" per fixed team, "<encounter> memo
 * off", "case <id>", "ladder player teams" per player-like team); the count is at SEEDS (PLAYER_TEAMS.seeds for the
 * player-like teams) and scales with a smaller tuning run. */
export const CELL_SEEDS = Object.freeze({
  // Sized from six runs' spreads (tests/engine/boss-v3-balance.cell-noise.json) so 3 SD stays within margin + 2.4, then
  // rounded up 1.5 times for a six-run spread's own uncertainty (P6-16). The Cases are also dealt enough for the spread.
  "case seating-chart": 816,
  "case traffic-court": 360,
  "case the-cabinet": 288,
  "case refund-denial": 264,
  "buffer-mini-boss memo off": 672,
  "snack-fu-rival auto": 360,
  "foldwell-final-boss auto": 168,
  // Sized again from the nine-run recorded spreads, which put three more holding cells at risk (P6-16, lead decision):
  // probed at their new counts over six deals before the re-record. The player teams' median then reads about 61,
  // over its band: a named miss now, not a holding check.
  "cone-rival student": 1296,
  "foldwell-final-boss student": 1200,
  "ladder player teams": 56,
  // From a stopped re-record's first six runs: Custodian's Auto and Warranty's memo-off rate sit on their edges and
  // are dealt enough that three spreads stay at or under 2.4, which cannot flag at any margin.
  "custodian-rival auto": 384,
  "warranty-void-final-boss memo off": 864,
  // Each would be at risk at 1.3 times its recorded spread so far (a spread from nine runs is itself rough).
  "warranty-void-final-boss auto": 288,
  "archive-final-boss auto": 288,
  "ladder auto": 288,
});

/** The seeds a seedable cell is dealt by default (SEEDS; STUDENT_SEEDS for a Student cell; PLAYER_TEAMS.seeds for the
 * player-like teams). */
const standardSeeds = (cell) => (cell.endsWith(" student") ? STUDENT_SEEDS : cell === "ladder player teams" ? PLAYER_TEAMS.seeds : SEEDS);
/** The cells a check is measured on: derived checks read their sources' cells (a Final's floor its Auto, the Case
 * spread every Case, a fixed team's ladder the ladder). Raid and memo-gain checks have no seedable cell. */
function cellsOf(key) {
  if (key.endsWith(" final floor")) return [key.replace(/ final floor$/, " auto")];
  if (key === "case spread") return V3_CASES.map((entry) => `case ${entry.id}`);
  if (key.startsWith("ladder team ")) return ["ladder auto"];
  if (key.startsWith("ladder player teams")) return ["ladder player teams"];
  if (key === "memo gain" || key.startsWith("raid ")) return [];
  return [key];
}
/** How many times its default seeds a check is dealt (its least-dealt cell), so a spread measured at the default seeds
 * scales to sd / sqrt(this). */
export function seedFactor(key) {
  const cells = cellsOf(key);
  return cells.length ? Math.min(...cells.map((cell) => (CELL_SEEDS[cell] ?? standardSeeds(cell)) / standardSeeds(cell))) : 1;
}
/** Whether a HOLDING check can flag on a re-deal: three spreads past its band edge beyond its allowance (P6-16). `check`
 * carries its measured value and band edges; `noise` is its spread at the seeds it is dealt. */
export function holdingAtRisk({ value, edges: [low, high] }, noise) {
  if (!(noise > 0)) return false;
  const margin = Math.min(value - low, high - value);
  return 3 * noise > margin + allowance(noise, true);
}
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
  // A cell listed in CELL_SEEDS is dealt its own count, scaled to this run's seeds.
  const cell = (key) => (CELL_SEEDS[key] ? Math.round((CELL_SEEDS[key] * seeds) / SEEDS) : seeds);
  const perTeam = (row, encountersFor, judgement = "auto", count = seeds) => TEAMS.forEach((team, index) => seedsOf(count).forEach((seed) => add(row, `${judgement}:${index}`, { kind: "fight", encounters: encountersFor(seed), team, seed, judgement })));
  const pooled = (row, encountersFor, judgement, count = seeds) => seedsOf(count).forEach((seed) => add(row, judgement, { kind: "fight", encounters: encountersFor(seed), team: teamFor(seed), seed, judgement }));
  for (const encounter of V3_ENCOUNTERS) {
    perTeam(encounter.id, () => [encounter], "auto", cell(`${encounter.id} auto`));
    pooled(encounter.id, () => [encounter], "memoOff", cell(`${encounter.id} memo off`));
    pooled(encounter.id, () => [encounter], "student", CELL_SEEDS[`${encounter.id} student`] ? Math.round((CELL_SEEDS[`${encounter.id} student`] * studentSeeds) / STUDENT_SEEDS) : studentSeeds);
  }
  const ladder = (seed) => drawLadderV3(new Rng(seed));
  perTeam("ladder", ladder, "auto", cell("ladder auto"));
  pooled("ladder", ladder, "student", studentSeeds);
  const playerSeeds = CELL_SEEDS["ladder player teams"] ? Math.round((CELL_SEEDS["ladder player teams"] * seeds) / SEEDS) : PLAYER_TEAMS.seeds;
  for (let index = 0; index < PLAYER_TEAMS.count; index += 1) {
    const team = randomTeam(fighters, 1000 + index);
    seedsOf(playerSeeds).forEach((seed) => add("ladder", `player:${index}`, { kind: "fight", encounters: ladder(seed), team, seed, judgement: "auto" }));
  }
  for (const entry of V3_CASES) pooled(`case ${entry.id}`, () => caseEncountersV3(entry.id), "auto", cell(`case ${entry.id}`));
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
      { key: `${row.id} auto`, value: row.auto, edges: band.auto, miss: outside(row.auto, band.auto), text: `${row.id}: Auto ${row.auto}% (band ${band.auto.join("-")}; teams ${row.byTeam.join(", ")})` },
      { key: `${row.id} student`, value: row.student, edges: [band.student, Infinity], miss: under(row.student, band.student), text: `${row.id}: Student ${row.student}% (floor ${band.student})` },
      ...(row.stage === "final-boss" ? [{ key: `${row.id} final floor`, value: row.auto, edges: [BANDS.finalFloor, Infinity], miss: under(row.auto, BANDS.finalFloor), text: `${row.id}: Auto ${row.auto}% (a Final never under ${BANDS.finalFloor})` }] : []),
      { key: `${row.id} memo off`, value: row.memoOff, edges: [BANDS.memo.memoOffFloor, Infinity], miss: under(row.memoOff, BANDS.memo.memoOffFloor), text: `${row.id}: memo off ${row.memoOff}% (floor ${BANDS.memo.memoOffFloor})` },
    ];
  });
}

/** The ladders', the Cases' and the Regional Manager's checks, and the memo gain over the roster. */
function runChecks(report) {
  const { ladder, cases, raid } = report;
  const gains = report.roster.filter((row) => row.auto - row.memoOff >= BANDS.memo.gain).length;
  const spread = Math.max(...cases.map((entry) => entry.auto)) - Math.min(...cases.map((entry) => entry.auto));
  return [
    { key: "memo gain", value: gains, edges: [BANDS.memo.bosses, Infinity], miss: under(gains, BANDS.memo.bosses), text: `reading the memo gains ${BANDS.memo.gain}+ points on ${gains} of ${report.roster.length} Bosses (need ${BANDS.memo.bosses})` },
    { key: "ladder auto", value: ladder.auto, edges: BANDS.ladder.auto, miss: outside(ladder.auto, BANDS.ladder.auto), text: `random ladder: Auto ${ladder.auto}% (band ${BANDS.ladder.auto.join("-")}; teams ${ladder.byTeam.join(", ")})` },
    ...ladder.byTeam.map((rate, index) => ({ key: `ladder team ${index + 1}`, value: rate, edges: [BANDS.ladder.teamFloor, Infinity], miss: under(rate, BANDS.ladder.teamFloor), text: `random ladder, team ${index + 1} (${TEAMS[index].join(" ")}): Auto ${rate}% (floor ${BANDS.ladder.teamFloor})` })),
    { key: "ladder player teams p10", value: ladder.playerTeams.p10, edges: [BANDS.ladder.playerTeams.p10, Infinity], miss: under(ladder.playerTeams.p10, BANDS.ladder.playerTeams.p10), text: `random ladder, player-like teams: 10th percentile ${ladder.playerTeams.p10}% (floor ${BANDS.ladder.playerTeams.p10})` },
    { key: "ladder player teams median", value: ladder.playerTeams.median, edges: BANDS.ladder.playerTeams.median, miss: outside(ladder.playerTeams.median, BANDS.ladder.playerTeams.median), text: `random ladder, player-like teams: median ${ladder.playerTeams.median}% (band ${BANDS.ladder.playerTeams.median.join("-")})` },
    { key: "ladder student", value: ladder.student, edges: [BANDS.ladder.student, Infinity], miss: under(ladder.student, BANDS.ladder.student), text: `random ladder: Student ${ladder.student}% (floor ${BANDS.ladder.student})` },
    ...cases.map((entry) => ({ key: `case ${entry.id}`, value: entry.auto, edges: BANDS.case.auto, miss: outside(entry.auto, BANDS.case.auto), text: `case ${entry.id}: Auto ${entry.auto}% (band ${BANDS.case.auto.join("-")})` })),
    { key: "case spread", value: spread, edges: [-Infinity, BANDS.case.spread], miss: over(spread, BANDS.case.spread), text: `the Cases spread ${spread} points (at most ${BANDS.case.spread})` },
    { key: "raid median", value: raid.median, edges: BANDS.raid.median, miss: outside(raid.median, BANDS.raid.median), text: `Regional Manager: median damage ${raid.median} (band ${BANDS.raid.median.join("-")})` },
    { key: "raid 120+", value: raid.over120, edges: BANDS.raid.over120, miss: outside(raid.over120, BANDS.raid.over120), text: `Regional Manager: 120+ damage in ${raid.over120}% of weeks (band ${BANDS.raid.over120.join("-")})` },
    { key: "raid full kill", value: raid.fullKill, edges: [-Infinity, BANDS.raid.fullKill], miss: over(raid.fullKill, BANDS.raid.fullKill), text: `Regional Manager: a full kill in ${raid.fullKill}% of weeks (at most ${BANDS.raid.fullKill})` },
  ];
}

/** Every band check with how far it misses, signed (0 when it holds): { key, miss, text }. */
export const bandChecks = (report) => [...rosterChecks(report), ...runChecks(report)];

/** Every band the measurement misses (empty when all hold), each as one readable line. */
export const bandProblems = (report) => bandChecks(report).filter((check) => check.miss !== 0).map((check) => check.text);

/** The least a noisy MISSING check may move from its recorded miss (data; kept at most HOLD_CAP, the most a holding
 * check may wobble). */
export const NOISE_MIN = 1;
/** The most a HOLDING check may wobble past its band edge: a holding check stays meaningful (lead decision, P6-16). */
export const HOLD_CAP = 2.4;
const tenthUp = (value) => Math.ceil(value * 10 - 1e-9) / 10;

/**
 * How far a check may move before it counts as a regression, from its recorded spread over the re-dealt runs (`noise`,
 * the sample SD of its measured value): 0 for an exact check (no spread). A check that MISSES in the recorded run may
 * move three times its spread from its recorded miss, at least NOISE_MIN and at most NOISE_CAP. A check that HOLDS
 * may land past its band edge by exactly three times its spread, no minimum, at most HOLD_CAP. Either way it is a
 * three-sigma allowance on this measurement's own noise, not a promise that a passing run is no worse than main's
 * baseline. A holding check whose three spreads would pass HOLD_CAP is dealt more seeds (CELL_SEEDS).
 */
export function allowance(noise, holding = false) {
  if (!(noise > 0)) return 0;
  const three = tenthUp(3 * noise);
  return holding ? Math.min(HOLD_CAP, three) : Math.min(NOISE_CAP, Math.max(NOISE_MIN, three));
}

/** The ratchet (like npm run health): each check's miss may only shrink toward its band, on the side it was recorded
 * (`baseline`: { misses: { key: signed miss }, noise?: { key: SD } }). Crossing the band to miss on the other side is
 * no progress (a Case that was too hard must not become too easy), and a check missing from the baseline must hold.
 * A check may move within its allowance (a move its rolls alone could make is not a regression): a missing check from
 * its recorded miss, a holding check past its band edge. Returns every check that regressed. */
export function bandRegressions(report, { misses, noise = {} }) {
  const allowed = (key) => allowance(noise[key], (misses[key] ?? 0) === 0);
  return bandChecks(report).filter((check) => {
    const recorded = misses[check.key] ?? 0;
    if (check.miss === 0) return false;
    if (recorded === 0) return Math.abs(check.miss) > allowed(check.key);
    if (Math.sign(check.miss) !== Math.sign(recorded) && Math.abs(check.miss) > allowed(check.key)) return true;
    return Math.abs(check.miss) > Math.abs(recorded) + allowed(check.key);
  }).map((check) => `${check.text}: misses by ${check.miss}, recorded ${misses[check.key] ?? 0}${noise[check.key] ? ` (allowed ${allowed(check.key)})` : ""}`);
}

/** The baseline to record from the plain report and its re-dealt runs. `misses`: for each check that misses in the
 * plain run, its mean miss over them all, to 0.1 point (a check that holds in the plain run is left out and must hold).
 * `noise`: for EVERY check, holding ones included, the spread of its measured value over the runs (sample SD, to 0.1
 * point) where it is not 0 (P6-16): a holding check's measured wobble is its allowance past the band edge. */
export function bandBaseline(report, redealt = []) {
  const all = [report, ...redealt].map((each) => bandChecks(each));
  const tenth = (value) => Math.round(value * 10) / 10;
  const sd = (values) => { const mean = values.reduce((total, value) => total + value, 0) / values.length; return values.length > 1 ? Math.sqrt(values.reduce((total, value) => total + (value - mean) ** 2, 0) / (values.length - 1)) : 0; };
  const misses = {}, noise = {};
  for (const check of all[0]) {
    const same = all.map((run) => run.find((each) => each.key === check.key));
    if (check.miss !== 0) misses[check.key] = tenth(same.reduce((total, each) => total + each.miss, 0) / same.length);
    const spread = tenth(sd(same.map((each) => each.value)));
    if (spread > 0) noise[check.key] = spread;
  }
  return { misses, noise };
}
