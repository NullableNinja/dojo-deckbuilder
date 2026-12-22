// Runs a browser check's independent cases a few at a time (scripts/check/shell-check.mjs). Most of a case is waiting
// on the page (a mat loading, a pause for its motion to finish), so a few in flight finish in a fraction of the time
// one after another takes, while the CPU stays far from full.

/** Runs `run(item, index)` for every item, at most `limit` at once; resolves to the results in the items' order. */
export async function inPool(items, limit, run) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await run(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
