// The dock's "Auto took" line beside the board's own notes (app/story/story-play.tsx). When the pick Auto took is the
// gain itself ("+10 XP"), the board's note for that gain would repeat it, so it is said once.

/** Auto's line first, then the board's notes it does not already name. */
export function besideAutoLine(said: readonly string[], notes: readonly string[]): string[] {
  return [...said, ...notes.filter((note) => !said.some((line) => line.endsWith(`: ${note}`)))];
}
