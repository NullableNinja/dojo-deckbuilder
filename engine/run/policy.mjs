// The auto-policy runner for RUN decisions (docs/cleanup/story-ladder-overlap.md §5, "one engine run layer"): a policy
// is a list of rows of data, and one function evaluates them. Each row says when it applies (`when`: facts and the
// value each must have) and what to do then (`then`). The first row whose facts all match wins, so a row's place in
// the list is its priority. The Corporate Ladder's Standing Orders read their hand-back rules through it
// (engine/ladder/orders.mjs); Story's Auto-steer is the next caller. Pure and framework-free: the caller works out the
// facts from its own run, and nothing here knows a mode, card or fighter.

/** Whether every fact a row names has the value it asks for (a row with no `when` always applies). */
export const rowApplies = (row, facts) => Object.entries(row.when ?? {}).every(([fact, wanted]) => facts[fact] === wanted);

/** The `then` of the first row that applies to `facts`, or `fallback` when none does. */
export function runPolicy(rows, facts, fallback = null) {
  const row = rows.find((candidate) => rowApplies(candidate, facts));
  return row ? row.then : fallback;
}
