// The Second Printing regression fingerprint (cut-over M12 step 0): seeded games on the Second Printing engine, every
// result field but the final state hashed, one digest per mode. It is the guard against an engine change moving a
// recorded game:
// tests/engine/fingerprint.test.mjs pins the digests, scripts/measure/engine-regression-fingerprint.mjs prints them.
// Framework-free and deterministic: every game is seeded, fighters are chosen by seat arithmetic, never by ID or name.
import { createHash } from "node:crypto";
import { createSecondPrintingModeGame } from "./game-factory.mjs";
import { SecondPrintingBossGame } from "./bosses/boss-game.mjs";
import { difficultyPolicy } from "./bots/difficulty.mjs";
import { baselinePolicy } from "./bots/policies.mjs";

const MAX_STEPS = 100000;
const hashResult = ({ state: _state, ...rest }) => createHash("sha256").update(JSON.stringify(rest)).digest("hex");
const fightersOf = (data) => data.cards.filter((card) => card.cardType === "Character");
/** The fighter for seat `seat` of game `seed`: spread over the roster, the same on every run. */
const pick = (fighters, seed, seat) => fighters[(seed * (7 + seat * 4) + seat * 3) % fighters.length];

/** One digest per mode over `games` seeded games each (Boss Blitz plays solo and co-op). */
export function secondPrintingFingerprint(data, { games = 12, table = null } = {}) {
  const fighters = fightersOf(data);
  const extra = table ? { table } : {};
  const runs = {
    "quick-duel": (seed) => createSecondPrintingModeGame(data, { seed, characters: [pick(fighters, seed, 0), pick(fighters, seed, 1)], ...extra }).run({ policy: difficultyPolicy("certified"), maxSteps: MAX_STEPS }),
    "tag-team": (seed) => createSecondPrintingModeGame(data, { seed, mode: "tag-team", players: 2, rosters: [0, 1].map((seat) => [0, 1, 2].map((slot) => pick(fighters, seed + slot * 13, seat))), ...extra }).run({ policy: difficultyPolicy("certified"), maxSteps: MAX_STEPS }),
    "standard-clash": (seed) => createSecondPrintingModeGame(data, { seed, mode: "standard-clash", players: 3 + (seed % 4), characters: [0, 1, 2, 3, 4, 5].slice(0, 3 + (seed % 4)).map((seat) => pick(fighters, seed, seat)), ...extra }).run({ policy: difficultyPolicy("certified"), maxSteps: MAX_STEPS }),
    "dojo-drama": (seed) => new SecondPrintingBossGame(data, { seed, mode: "dojo-drama", players: 1 + (seed % 2), ...extra }).run({ policy: baselinePolicy, maxSteps: MAX_STEPS }),
  };
  const digests = {};
  const finished = {};
  for (const [mode, run] of Object.entries(runs)) {
    const all = createHash("sha256");
    let done = 0;
    for (let seed = 1; seed <= games; seed += 1) {
      const result = run(seed);
      if (result.winner !== null) done += 1;
      all.update(hashResult(result));
    }
    digests[mode] = all.digest("hex").slice(0, 24);
    finished[mode] = done;
  }
  return { games, digests, finished };
}
