// Card stamps (content/card-stamps.json): a per-card ladder earned by using the card in matches that pay.
// Pure and deterministic: usage is plain data { [key]: { plays, wins } }, keyed by catalog ID (First Printing) or
// "SP:" + catalog ID (Second Printing, whose cards reuse First Printing IDs). It never reads a card's name.

export const usageKey = (catalogId, edition) => edition === "second-printing" ? `SP:${catalogId}` : catalogId;

/** The ladder, in order, validated. */
export function stampLadder(json) {
  const ladder = json?.ladder ?? [];
  if (!ladder.length) throw new Error("card-stamps.json: an empty ladder");
  ladder.forEach((rung, index) => {
    if (!rung.id || !Number.isInteger(rung.plays) || !Number.isInteger(rung.wins) || rung.plays < 1 || rung.wins < 0) throw new Error(`card-stamps.json: bad rung ${rung.id}`);
    if (index && (rung.plays < ladder[index - 1].plays || rung.wins < ladder[index - 1].wins)) throw new Error(`card-stamps.json: rung ${rung.id} is easier than the one before`);
  });
  return ladder;
}

/** The rungs a card has reached (empty before its first play). */
export function stampsOf(entry, ladder) {
  const plays = entry?.plays ?? 0, wins = entry?.wins ?? 0;
  return ladder.filter((rung) => plays >= rung.plays && wins >= rung.wins);
}
export const stampOf = (entry, ladder) => stampsOf(entry, ladder).at(-1) ?? null;
/** The next rung and how far along it is. */
export function nextStamp(entry, ladder) {
  const next = ladder[stampsOf(entry, ladder).length];
  return next ? { rung: next, plays: entry?.plays ?? 0, wins: entry?.wins ?? 0 } : null;
}

/** Add one match's plays ({ key: count }); `won` counts them as wins too. Returns the new usage and newly reached rungs. */
export function recordPlays(usage, played, won, ladder) {
  const next = { ...usage };
  const earned = [];
  for (const [key, count] of Object.entries(played ?? {})) {
    if (!(count > 0)) continue;
    const before = stampsOf(next[key], ladder).length;
    next[key] = { plays: (next[key]?.plays ?? 0) + count, wins: (next[key]?.wins ?? 0) + (won ? count : 0) };
    for (const rung of stampsOf(next[key], ladder).slice(before)) earned.push({ key, stamp: rung.id, unlocks: rung.unlocks });
  }
  return { usage: next, earned };
}

/** Two devices' usage for the same profile: the larger count of each. */
export function mergeUsage(left = {}, right = {}) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return Object.fromEntries([...keys].map((key) => [key, { plays: Math.max(left[key]?.plays ?? 0, right[key]?.plays ?? 0), wins: Math.max(left[key]?.wins ?? 0, right[key]?.wins ?? 0) }]));
}
