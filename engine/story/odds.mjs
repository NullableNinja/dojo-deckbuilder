// Bout odds (framework §3.6, S9, SM2-136): a bout's chance, measured by playing it on the real rules engine from a
// fixed set of seeds, so the same setup always shows the same odds. This module is the pure part: the seed set, the
// cache key and the tally. Playing one bout is the caller's (`play(setup) -> { won, hpAfter }`): the app runs it in a
// Web Worker on the match engine, tests pass a stand-in. Quick-file is open only to a routine fight at the package's
// `rules.quickFile.minOdds` or better (SM2-238); the chapter run checks the odds it is given.

/** The fixed seeds every odds measurement plays (a setup's own seed is not used, so odds do not move with it). */
export const ODDS_SEEDS = /* @__PURE__ */ Object.freeze([1009, 2003, 3001, 4007, 5003, 6007, 7001, 8009]);

/** The parts of a bout setup that change its odds (not its seed, scene or prizes): the cache key. A Boss fight's
 *  profile, stage, encounter and corner are part of it. */
export function oddsKey(setup) {
  const { kind, protagonistId, opponentId, difficulty, opponentHp, seats } = setup;
  const boss = setup.bossFight ? { bossProfileId: setup.bossFight.bossProfileId, stage: setup.bossFight.stage, encounter: setup.bossFight.encounter ?? null, corner: setup.bossFight.corner ?? [] } : null;
  return JSON.stringify({ kind, protagonistId, opponentId, difficulty, opponentHp, seats, ...(boss ? { bossFight: boss } : {}) });
}

/**
 * Plays a setup from each seed and tallies it: the share won, and the HP the protagonist loses on average in the bouts
 * won (what a win costs). `play` receives the setup with the seed replaced.
 */
export function boutOdds(setup, play, seeds = ODDS_SEEDS) {
  const results = seeds.map((seed) => play({ ...setup, seed }));
  const wins = results.filter((result) => result.won);
  const startHp = setup.seats?.[0]?.hp ?? 0;
  const hpLost = wins.length ? Math.round(wins.reduce((sum, result) => sum + Math.max(0, startHp - result.hpAfter), 0) / wins.length) : startHp;
  return { win: wins.length / results.length, hpLost, runs: results.length };
}

/** A share as a whole percentage. */
export const percent = (share) => `${Math.round(share * 100)}%`;

/**
 * Whether a bout may be quick-filed with these odds: routine fights only (the setup's `quickFile` names the package's
 * threshold), at that threshold or better.
 */
export function quickFileOpen(setup, odds) {
  return Boolean(setup?.quickFile) && Boolean(odds) && odds.win >= setup.quickFile.minOdds;
}

/** "boss 48% → 55%": how a choice moves the boss odds (null until both are known). */
export function oddsChange(before, after) {
  if (!before || !after) return null;
  return `boss ${percent(before.win)} → ${percent(after.win)}`;
}
