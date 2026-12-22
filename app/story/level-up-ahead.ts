// The boss odds a level-up will ask for, known while the bout before it is still on the reel: the watched bout is
// played whole before its reel opens, so its result is known. The engine files that result on a copy of the run
// (`step` is pure: the live run, its seed and its draws are untouched) and, when the next decision is a level-up, deals
// the boss as it stands and after each pick (levelUpPreviews). Nothing here is shown; the setups only go to the odds
// cache, measured ahead, so the level-up sheet opens on odds already known.
import { step } from "../../engine/story/chapter-run.mjs";
import { decisionOf, levelUpPreviews, type RunAction, type RunEnv, type RunState } from "./story-view.ts";
import type { BoutToPlay } from "./story-bout-play.ts";
import { softFailure } from "../platform/soft-failure.ts";

/** The boss setups the level-up after `filed` will measure; none when filing it leads somewhere else. */
export function levelUpAhead(env: RunEnv, state: RunState, filed: RunAction): BoutToPlay[] {
  let next: RunState;
  try { next = (step(env, state, filed) as { state: RunState }).state; } catch (error) { softFailure("saga-level-up-ahead", error); return []; }
  const decision = decisionOf(env, next);
  if (decision.kind !== "levelUp") return [];
  const { before, after } = levelUpPreviews(env, next, decision.options);
  return [before, ...after].filter(Boolean) as BoutToPlay[];
}
