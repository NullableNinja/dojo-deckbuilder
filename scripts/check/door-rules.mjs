// The door rules of the code-health ratchet (scripts/check/code-health.mjs): work that must go through one door, counted
// wherever app or script code does it by hand. Each takes a repo path and the file's code with comments and string
// insides blanked (code-health's lexer) and returns how many times the file goes around the door.

/** Calls that pay Merit without the reward door (careerStore.fileResult); only the career module itself may make them. */
const MERIT_GRANT_PATTERN = /\.(?:recordMatch|recordFieldTestRun|recordSparringSheet|recordWeeklyBoss|recordContract|recordPunchCard|grantRewards|applyMatchResult|applyFieldTestRun|applySparringSheet|applyWeeklyBoss|applyJobBoard|applyPunchCard)\s*\(/g;
const MERIT_GRANT_ROOTS = ["app/", "src/"];
const REWARD_DOOR = "app/career/career.ts";
/** Playing a bout on by hand: the runtime's own loop, or the engine's automatic step beside moves applied by hand. */
const RUN_TO_END_PATTERN = /\.runToEnd\s*\(/g;
const AUTOMATIC_STEP_PATTERN = /\.advanceAutomaticEvents\s*\(/g;
const APPLIES_MOVES_PATTERN = /\.(?:applyAction|resolveChoice)\s*\(/;
const PLAY_ON_ROOTS = ["app/", "scripts/", "src/", "desktop/"];
/** The app's doors onto engine/bout/: the headless runner (playOut) and the mat's Skip to result (skipToResult). */
const PLAY_ON_DOORS = new Set(["app/mat/play-out.ts", "app/mat/auto-battle-controls.ts"]);
export function meritGrants(repoPath, code) {
  if (repoPath === REWARD_DOOR || !MERIT_GRANT_ROOTS.some((root) => repoPath.startsWith(root))) return 0;
  return (code.match(MERIT_GRANT_PATTERN) ?? []).length;
}

/** Places in app or script code that play a bout on by themselves instead of through engine/bout/ (or an app door onto it). */
export function playOnLoops(repoPath, code) {
  if (PLAY_ON_DOORS.has(repoPath) || !PLAY_ON_ROOTS.some((root) => repoPath.startsWith(root))) return 0;
  const runs = (code.match(RUN_TO_END_PATTERN) ?? []).length;
  const steps = APPLIES_MOVES_PATTERN.test(code) ? (code.match(AUTOMATIC_STEP_PATTERN) ?? []).length : 0;
  return runs + steps;
}
