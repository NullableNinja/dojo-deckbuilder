// Story Auto's real-engine floor (docs/decisions/story-auto-floor.md): how often Auto wins each kind of bout in every
// live chapter, measured as the odds sheet measures it, against the floors in the package's rules. One Auto run is
// driven by autoAction, and each bout is settled by the real engine from its own seed. At each first attempt, the bout
// is played from the 8 ODDS_SEEDS. Those seeds are shared by every bout and the bouts of a run share its HP, so a
// kind's average fails only when its 95% interval, clustered by run and by odds seed, is wholly under the floor; under
// it but reaching it is a "near floor" notice (#526's rule; docs/qa/seed-clustering-2026-12-23.md). Failures that are
// known today are listed in data that may only shrink (the ratchet), so main stays green while a new chapter, or a
// bout that gets harder, fails by chapter, kind and opponent. A cell under its floor is played again on 40 confirmation
// seeds and fails only when it is under there too (SAF-8).
// Pure apart from the bouts it plays; the pool that spreads the runs over workers is check-auto-floor.mjs.
import { readFileSync } from "node:fs";
import { boutSetup, createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { ODDS_SEEDS } from "../../engine/story/odds.mjs";
import { againstFloor, clusteredInterval, combinedHalfWidth } from "../lib/clustered-interval.mjs";

/** The run seeds of every chapter (the #472 method: 14 Auto runs). */
export const FLOOR_RUN_SEEDS = Object.freeze(Array.from({ length: 14 }, (_, at) => at + 1));
/**
 * The odds seeds a cell under its floor is played again from before it fails (SAF-8): 40 fixed seeds, none of them an
 * ODDS_SEED, so 8 seeds that happen to hold a few close losses can't fail a bout that wins on most others.
 */
export const CONFIRM_SEEDS = Object.freeze(Array.from({ length: 40 }, (_, at) => 100_003 + at * 7_919));
/** Where today's known failures are kept: they may only be removed. */
export const KNOWN_FILE = "content/story/auto-floor-known.json";

/** The engine action that files a bout Auto played, from the bout's own result (as the board files a watched bout). */
function ownResult(run, outcome) {
  const hpAfter = Math.max(0, Math.min(run.maxHp, Math.round(outcome.hpAfter)));
  const opponentHp = typeof outcome.opponentHpAfter === "number" ? { opponentHpAfter: Math.max(0, Math.round(outcome.opponentHpAfter)) } : {};
  return { type: "boutResult", how: "watched", won: outcome.won, hpAfter: outcome.won ? Math.max(1, hpAfter) : hpAfter, ...opponentHp };
}

/** Whether a job measures a bout: every bout, or only those of the cells it confirms (an opponent of "all": the kind's). */
const measures = (cells, setup) => !cells || cells.some((cell) => cell.kind === setup.kind && (cell.opponentId === "all" || cell.opponentId === setup.opponentId));

/** One Auto run of a chapter: every first-attempt bout's win odds (the share of the odds seeds it wins, as
 *  engine/story/odds.mjs boutOdds measures them) with each seed's result, and whether the run won the chapter. A
 *  confirmation job names its own odds seeds and the cells it measures; the run itself goes the same way. */
export function measureRun(env, { arcId, chapterId, seed, oddsSeeds = ODDS_SEEDS, cells }, playBout) {
  const bouts = [];
  let run = createChapterRun(env, { arcId, chapterId, seed });
  for (let guard = 0; guard < 3000 && run.status === "active"; guard += 1) {
    const setup = boutSetup(env, run);
    if (!setup) { run = step(env, run, autoAction(env, run)).state; continue; }
    // A boss retried on a Spare Uniform is the same bout again, hurt: the floor reads the first try.
    if (!setup.attempt && measures(cells, setup)) {
      const perSeed = oddsSeeds.map((oddsSeed) => (playBout({ ...setup, seed: oddsSeed }).won ? 1 : 0));
      bouts.push({ chapterId, runSeed: seed, kind: setup.kind, protagonistId: setup.protagonistId, opponentId: setup.opponentId, level: run.level, margin: run.hp - setup.opponentHp, win: mean(perSeed), perSeed });
    }
    run = step(env, run, ownResult(run, playBout(setup))).state;
  }
  return { chapterId, seed, bouts, won: run.status === "won" };
}

/** Every live chapter's runs: one job per chapter and seed. */
export function floorJobs(env, arcIds, seeds = FLOOR_RUN_SEEDS) {
  return arcIds.flatMap((arcId) => env.pkg.arcs.get(arcId).chapters.flatMap((chapterId) => seeds.map((seed) => ({ arcId, chapterId, seed }))));
}

/** A chapter's floors: the package's, with its act's stricter ones (`byAct`) laid over them kind by kind. */
export function floorsFor(rules, act) {
  const { byAct = {}, ...base } = rules.autoFloors ?? {};
  const over = byAct[act] ?? {};
  return Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(over)])].map((kind) => [kind, { ...base[kind], ...over[kind] }]));
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const groupBy = (items, keyOf) => items.reduce((groups, item) => groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]), new Map());

/** A cell's name in the known list and in the report. */
export const cellKey = ({ chapterId, kind, opponentId, rule }) => `${chapterId} ${kind} ${opponentId} ${rule}`;

/**
 * A kind's average over a chapter and the half-width of its 95% interval: clustered by run (a run's bouts share its HP
 * and level) and by odds seed (every bout plays the same ODDS_SEEDS), the two in quadrature.
 */
export function kindInterval(group) {
  const byRun = clusteredInterval(group, { keyOf: (bout) => bout.runSeed, valueOf: (bout) => bout.win }).halfWidth;
  const seedResults = group.flatMap((bout) => (bout.perSeed ?? []).map((won, at) => ({ at, won })));
  const bySeed = clusteredInterval(seedResults, { keyOf: (result) => result.at, valueOf: (result) => result.won }).halfWidth;
  return { average: mean(group.map((bout) => bout.win)), halfWidth: combinedHalfWidth(byRun, bySeed) };
}

/** The odds seed (an index into `seeds`) the bouts lose on most often: one shared seed can sink every bout's odds. */
export function mostLostSeed(bouts, seeds = ODDS_SEEDS) {
  const losses = seeds.map((_, at) => bouts.filter((bout) => bout.perSeed?.[at] === 0).length);
  return losses.indexOf(Math.max(...losses));
}

/** Each chapter's kinds with a floor, by the kind's own floor. */
function floorGroups(bouts, floorsOf) {
  return [...groupBy(bouts, (bout) => `${bout.chapterId} ${bout.kind}`).values()]
    .map((group) => ({ group, floor: floorsOf(group[0].chapterId)[group[0].kind] }))
    .filter(({ floor }) => floor);
}

/**
 * The cells under their floor. `mean`: a kind's average over the chapter whose whole 95% interval (kindInterval) is
 * under the floor (opponent "all"; its weakest opponents are named). `min`: any single bout under the kind's per-bout
 * floor, by opponent (Quick-file needs 75%), saying how many of those bouts lose on the most-lost odds seed.
 */
export function floorFailures(bouts, floorsOf, seeds = ODDS_SEEDS) {
  const failures = [];
  const dominant = mostLostSeed(bouts, seeds);
  for (const { group, floor } of floorGroups(bouts, floorsOf)) {
    const { chapterId, kind } = group[0];
    if (floor.mean !== undefined) {
      const { average, halfWidth } = kindInterval(group);
      if (againstFloor(average, halfWidth, floor.mean) === "under") failures.push({ chapterId, kind, opponentId: "all", rule: "mean", value: average, halfWidth, floor: floor.mean, weakest: weakest(group) });
    }
    if (floor.min === undefined) continue;
    for (const [opponentId, faced] of groupBy(group, (bout) => bout.opponentId)) {
      const under = faced.filter((bout) => bout.win < floor.min);
      if (under.length) failures.push({ chapterId, kind, opponentId, rule: "min", value: Math.min(...under.map((bout) => bout.win)), floor: floor.min, under: under.length, of: faced.length, onMostLostSeed: under.filter((bout) => bout.perSeed?.[dominant] === 0).length, mostLostSeed: seeds[dominant] });
    }
  }
  return failures.sort((a, b) => cellKey(a).localeCompare(cellKey(b)));
}

/** The confirmation jobs for cells under their floor: every run of their chapters, measuring only those cells' bouts. */
export function confirmJobs(failures, jobs) {
  const cellsOf = groupBy(failures, (cell) => cell.chapterId);
  return jobs.filter((job) => cellsOf.has(job.chapterId)).map((job) => ({ ...job, oddsSeeds: CONFIRM_SEEDS, cells: cellsOf.get(job.chapterId).map(({ kind, opponentId }) => ({ kind, opponentId })) }));
}

/**
 * The cells still under their floor on the CONFIRM_SEEDS (SAF-8), each with what the confirmation measured beside it,
 * and those the confirmation cleared. Only a cell under on both fails; one whose confirmation met none of its bouts
 * (`confirmed: null`) fails too, so the gate never passes on nothing measured.
 */
export function confirmedFailures(failures, confirmBouts, floorsOf) {
  const again = new Map(floorFailures(confirmBouts, floorsOf, CONFIRM_SEEDS).map((cell) => [cellKey(cell), cell]));
  const measured = failures.map((cell) => ({ ...cell, confirmed: again.get(cellKey(cell)) ?? confirmedPass(cell, confirmBouts) }));
  const cleared = (cell) => !again.has(cellKey(cell)) && cell.confirmed !== null;
  return { failures: measured.filter((cell) => !cleared(cell)), passed: measured.filter(cleared) };
}

/** What the confirmation measured for a cell it cleared: the kind's average, or the opponent's lowest bout. */
function confirmedPass(cell, confirmBouts) {
  const group = confirmBouts.filter((bout) => bout.chapterId === cell.chapterId && bout.kind === cell.kind && (cell.rule === "mean" || bout.opponentId === cell.opponentId));
  if (!group.length) return null;
  if (cell.rule === "mean") { const { average, halfWidth } = kindInterval(group); return { value: average, halfWidth, floor: cell.floor }; }
  return { value: Math.min(...group.map((bout) => bout.win)), under: 0, of: group.length, floor: cell.floor };
}

/** Kinds whose average is under the floor but whose interval still reaches it: reported, never failed (the seeds can't tell). */
export function nearFloor(bouts, floorsOf) {
  return floorGroups(bouts, floorsOf).filter(({ floor }) => floor.mean !== undefined).flatMap(({ group, floor }) => {
    const { average, halfWidth } = kindInterval(group);
    return againstFloor(average, halfWidth, floor.mean) === "near" ? [{ chapterId: group[0].chapterId, kind: group[0].kind, opponentId: "all", rule: "mean", value: average, halfWidth, floor: floor.mean }] : [];
  }).sort((a, b) => cellKey(a).localeCompare(cellKey(b)));
}

/** A kind's opponents in the chapter, weakest first, with their average odds. */
function weakest(group) {
  return [...groupBy(group, (bout) => bout.opponentId)].map(([opponentId, faced]) => ({ opponentId, win: mean(faced.map((bout) => bout.win)), n: faced.length })).sort((a, b) => a.win - b.win);
}

/** The known list on disk: its cells' keys. */
export function readKnown(root = ".") {
  return JSON.parse(readFileSync(`${root}/${KNOWN_FILE}`, "utf8")).cells.map(cellKey);
}

/** The ratchet: failures not on the known list (a regression, or a new chapter), and known cells that now pass (remove them). */
export function compareKnown(failures, known) {
  const failing = new Set(failures.map(cellKey));
  const listed = new Set(known);
  return { fresh: failures.filter((failure) => !listed.has(cellKey(failure))), cleared: known.filter((key) => !failing.has(key)) };
}
