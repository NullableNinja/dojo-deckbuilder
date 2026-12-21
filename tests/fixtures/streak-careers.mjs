// Careers for the streak-sync tests (tests/career/streak-sync*.test.mjs): a fresh career, a match receipt, a copy saved
// before stamps, the merge as it was, and pairs of copies that played on apart, plus the merge's properties over many pairs.
import assert from "node:assert/strict";
import { economy, normalizeState } from "../../app/career/career.ts";
import { mergeStreaks } from "../../engine/economy/career-schema.mjs";
import { Rng } from "../../engine/rng.mjs";

export const STREAK_BONUS = economy.packs.earnRules.bonuses.find((bonus) => bonus.when === "every-third-consecutive-win").id;
export const fresh = () => economy.newCareer({ profileId: "streak", createdAt: "2026-12-01T00:00:00Z", rngSeed: 9 });
/** Each match on its own day, so the first-win bonus never hides what the streak pays. */
const DAY = (index) => `2026-12-${String(1 + (index % 28)).padStart(2, "0")}`;
export const receipt = (index, won) => ({ matchId: `m${index}`, mode: "quick-duel", table: "vs-bots", result: won ? "win" : "loss", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, day: DAY(index), at: `2026-12-18T10:${String(index).padStart(2, "0")}:00.000Z` });
/** A copy saved before stamps existed, read back by this build: its streak carries the baseline stamp. */
export const withoutStamp = (state) => { const { lastResult: _stamp, ...streak } = state.streak; return normalizeState(JSON.parse(JSON.stringify({ ...state, streak }))); };
/** The merge as it was: the larger streak and the later win day, whatever each copy last saw. */
export const oldStreakMerge = (left, right) => ({ ...left, current: Math.max(left.current, right.current), best: Math.max(left.best, right.best), lastWinDay: [left.lastWinDay, right.lastWinDay].filter(Boolean).sort().pop() ?? null });

/**
 * A pair of copies of one career that each played on from a shared start. Now and then one was saved before stamps
 * (`withoutStamp`), the mixed fleet an update leaves behind.
 */
export function divergedPair(rng) {
  let left = fresh(), right = fresh();
  for (let index = 0; index < 12; index += 1) {
    const won = rng.next() < 0.6, side = rng.next() < 0.5;
    if (side) left = economy.applyMatchResult(left, receipt(index, won)).state;
    else right = economy.applyMatchResult(right, receipt(index, won)).state;
  }
  const unstamped = rng.next();
  return [unstamped < 0.1 ? withoutStamp(left) : left, unstamped > 0.9 ? withoutStamp(right) : right];
}

/** The merged streak is exactly this copy's: its streak, win day and stamp together. */
export const wholeCopy = (merged, streak) => merged.current === streak.current && merged.lastWinDay === streak.lastWinDay && merged.lastResult === streak.lastResult;

/**
 * Over `pairs` diverged pairs: either order, merging again and merging a copy already in change nothing; the result is
 * one whole copy's streak, never above both copies', and keeps the better best. (Not associative once a baseline copy
 * is in a three-way merge, so that is not claimed.)
 */
export function assertMergeProperties(pairs, seed) {
  const rng = new Rng(seed);
  for (let pair = 0; pair < pairs; pair += 1) {
    const [left, right] = divergedPair(rng);
    const merged = mergeStreaks(left.streak, right.streak);
    assert.deepEqual(mergeStreaks(right.streak, left.streak), merged, `pair ${pair}: either order`);
    assert.deepEqual(mergeStreaks(merged, merged), merged, `pair ${pair}: merging again changes nothing`);
    assert.deepEqual(mergeStreaks(merged, left.streak), merged, `pair ${pair}: a copy already merged in changes nothing`);
    assert.ok(wholeCopy(merged, left.streak) || wholeCopy(merged, right.streak), `pair ${pair}: one whole copy's streak`);
    assert.ok(merged.current <= Math.max(left.streak.current, right.streak.current), `pair ${pair}: never above the old merge's`);
    assert.equal(merged.best, Math.max(left.streak.best, right.streak.best));
  }
}
