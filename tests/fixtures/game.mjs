// The shared seeded game fixture (cleanup wave 0h): the live Second Printing data the app deals, a seeded Quick Duel
// played to the end by the engine's own bots, and a compact, stable summary of a finished bout that any test can
// compare. Tests that build their own game data can adopt this one file instead.
//
//   import { quickDuel, playOut, boutSummary, stableHash } from "./fixtures/game.mjs";
//   const game = playOut(quickDuel({ seed: 7 }));
//   assert.equal(boutSummary(game).winner, 0);
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData } from "../../engine/game.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { baseRosterData } from "./base-roster.mjs";

const readEdition = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));

/** The base rules data (engine/rules-loader.mjs), loaded once per test process, on the fixture roster (the base 41
 * fighters, ./base-roster.mjs) so a fighter dropped into content/additions/ never moves a seeded result. */
export const baseData = baseRosterData(await loadGameData());

/** The live Second Printing runtime pack, as the app deals it. */
export const secondPrintingData = (() => {
  const runtime = readEdition("runtime.json");
  return createSecondPrintingData(baseData, { cards: runtime.cards, programs: runtime.programs, statuses: readEdition("statuses.json"), learnedCombos: runtime.learnedCombos });
})();

/** Every base fighter (Character card), in catalog order. */
export const fighters = baseData.cards.filter((card) => card.cardType === "Character");

/** A fixed, seed-chosen fighter for a seat: the same seed always seats the same two fighters. */
export const fighterFor = (seed, seat) => fighters[(seed * 5 + seat * 7) % fighters.length];

/** A seeded two-seat Second Printing Quick Duel, not yet played. */
export function quickDuel({ seed = 1, strategies = ["balanced", "balanced"], characters = null, table = {} } = {}) {
  const seats = characters ?? [fighterFor(seed, 0), fighterFor(seed, 1)];
  return createSecondPrintingModeGame(secondPrintingData, { seed, mode: "quick-duel", players: 2, characters: seats, strategies, table });
}

/** Play a game to its end with the engine's own bots (game.run) and return it. */
export function playOut(game, options = {}) {
  game.run(options);
  return game;
}

/** A canonical JSON string: object keys sorted at every depth, so equal values always serialize the same way. */
export function canonicalJson(value) {
  return JSON.stringify(value, (_key, item) => {
    if (item instanceof Map) return Object.fromEntries([...item.entries()].sort(([a], [b]) => String(a).localeCompare(String(b))));
    if (item instanceof Set) return [...item];
    if (item && typeof item === "object" && !Array.isArray(item)) return Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]));
    return item;
  });
}

/** A short, stable hash of any JSON-able value (sha256 of its canonical JSON, first 16 hex digits). */
export function stableHash(value) {
  return createHash("sha256").update(canonicalJson(value ?? null)).digest("hex").slice(0, 16);
}

/** What a finished engine bout comes to: winner, rounds, turns, final HP per seat and a hash of every decision. */
export function boutSummary(game) {
  return {
    winner: game.winner,
    reason: game.reason,
    rounds: game.round,
    turns: game.turns,
    finalHp: game.players.map((player) => player.hp),
    decisions: game.decisions.length,
    decisionHash: stableHash(game.decisions),
  };
}
