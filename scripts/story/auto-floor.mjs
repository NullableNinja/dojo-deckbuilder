// Story Auto's real-engine floor (docs/decisions/story-auto-floor.md): how often Auto wins each kind of bout in every
// live chapter, measured as the odds sheet measures it, against the floors in the package's rules. One Auto run is
// driven by autoAction, and each bout is settled by the real engine from its own seed. At each first attempt, the bout
// is played from the 8 ODDS_SEEDS. Failures that are known today are listed in data that may only shrink (the
// ratchet), so main stays green while a new chapter, or a bout that gets harder, fails by chapter, kind and opponent.
// Pure apart from the bouts it plays; the pool that spreads the runs over workers is check-auto-floor.mjs.
import { readFileSync } from "node:fs";
import { boutSetup, createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { boutOdds } from "../../engine/story/odds.mjs";

/** The run seeds of every chapter (the #472 method: 14 Auto runs). */
export const FLOOR_RUN_SEEDS = Object.freeze(Array.from({ length: 14 }, (_, at) => at + 1));
/** Where today's known failures are kept: they may only be removed. */
export const KNOWN_FILE = "content/story/auto-floor-known.json";

/** The engine action that files a bout Auto played, from the bout's own result (as the board files a watched bout). */
function ownResult(run, outcome) {
  const hpAfter = Math.max(0, Math.min(run.maxHp, Math.round(outcome.hpAfter)));
  const opponentHp = typeof outcome.opponentHpAfter === "number" ? { opponentHpAfter: Math.max(0, Math.round(outcome.opponentHpAfter)) } : {};
  return { type: "boutResult", how: "watched", won: outcome.won, hpAfter: outcome.won ? Math.max(1, hpAfter) : hpAfter, ...opponentHp };
}

/** One Auto run of a chapter: every first-attempt bout's win odds, and whether the run won the chapter. */
export function measureRun(env, { arcId, chapterId, seed }, playBout) {
  const bouts = [];
  let run = createChapterRun(env, { arcId, chapterId, seed });
  for (let guard = 0; guard < 3000 && run.status === "active"; guard += 1) {
    const setup = boutSetup(env, run);
    if (!setup) { run = step(env, run, autoAction(env, run)).state; continue; }
    // A boss retried on a Spare Uniform is the same bout again, hurt: the floor reads the first try.
    if (!setup.attempt) bouts.push({ chapterId, kind: setup.kind, protagonistId: setup.protagonistId, opponentId: setup.opponentId, level: run.level, margin: run.hp - setup.opponentHp, win: boutOdds(setup, playBout).win });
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
 * The cells under their floor. `mean`: a kind's average over the chapter (opponent "all"; its weakest opponents are
 * named). `min`: any single bout under the kind's per-bout floor, by opponent (Quick-file needs 75%).
 */
export function floorFailures(bouts, floorsOf) {
  const failures = [];
  for (const [, group] of groupBy(bouts, (bout) => `${bout.chapterId} ${bout.kind}`)) {
    const { chapterId, kind } = group[0];
    const floor = floorsOf(chapterId)[kind];
    if (!floor) continue;
    const average = mean(group.map((bout) => bout.win));
    if (floor.mean !== undefined && average < floor.mean) failures.push({ chapterId, kind, opponentId: "all", rule: "mean", value: average, floor: floor.mean, weakest: weakest(group) });
    if (floor.min === undefined) continue;
    for (const [opponentId, faced] of groupBy(group, (bout) => bout.opponentId)) {
      const under = faced.filter((bout) => bout.win < floor.min);
      if (under.length) failures.push({ chapterId, kind, opponentId, rule: "min", value: Math.min(...under.map((bout) => bout.win)), floor: floor.min, under: under.length, of: faced.length });
    }
  }
  return failures.sort((a, b) => cellKey(a).localeCompare(cellKey(b)));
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
