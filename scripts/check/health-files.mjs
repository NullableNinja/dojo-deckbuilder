// The health ratchet's pointer (scripts/check/code-health.mjs): when a total gets worse, the files whose own numbers
// rose since the baseline, so the report says where the regression came from.

function fileScore(entry = {}) {
  return {
    lines: entry.lines ?? 0,
    longFunctions: entry.longFunctions?.length ?? 0,
    silentCatches: entry.silentCatches ?? 0,
    firstPrinting: entry.firstPrinting ?? 0,
    meritGrants: entry.meritGrants ?? 0,
    playOnLoops: entry.playOnLoops ?? 0,
  };
}

/** Files whose own numbers rose since the baseline, to point at where a regression came from. */
export function worseFiles(baselineFiles, nowFiles) {
  const worse = [];
  for (const [path, entry] of Object.entries(nowFiles)) {
    const before = fileScore(baselineFiles[path]);
    const now = fileScore(entry);
    const rose = Object.keys(now).filter((key) => now[key] > before[key]).map((key) => `${key} ${before[key]} -> ${now[key]}`);
    if (rose.length) worse.push(`${path}: ${rose.join(", ")}`);
  }
  return worse;
}
