// Shared setup for the Second Printing Tag Team and Free-for-All tests: the live runtime pack (what the app deals),
// seated by mode, and a replay of a match's recorded decisions.
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData } from "../../engine/game.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { baseRosterData } from "../fixtures/base-roster.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const runtime = read("runtime.json");
// The fixture roster (the base 41): seed-picked seats never move when a fighter is dropped in.
const base = baseRosterData(await loadGameData());
export const data = createSecondPrintingData(base, { cards: runtime.cards, programs: runtime.programs, statuses: read("statuses.json"), learnedCombos: runtime.learnedCombos });
export const fighters = base.cards.filter((card) => card.cardType === "Character");

/** Seat `seat`'s three-fighter roster for a seed: distinct fighters, none shared with another seat. */
export const rosterFor = (seat, seed = 0) => [0, 1, 2].map((slot) => fighters[(seed * 7 + seat * 3 + slot) % fighters.length].catalogId);

/** A Second Printing game in a mode: Tag Team seats rosters, Free-for-All one distinct fighter a seat. */
export function seatGame(mode, { seed = 1, players = 2, teams = null, table = {} } = {}) {
  const seats = mode === "tag-team" ? { rosters: Array.from({ length: players }, (_, seat) => rosterFor(seat, seed)) } : { characters: Array.from({ length: players }, (_, seat) => fighters[(seed * 5 + seat * 7) % fighters.length]) };
  return createSecondPrintingModeGame(data, { seed, mode, players, ...seats, ...(teams ? { teams } : {}), table, strategies: Array(players).fill("balanced") });
}

/** The Second Printing tests stage their own scenes: no Location in play. */
export function withoutScenes(game) { game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices(); return game; }

/** Play a match's recorded decisions (game.decisions from run()) into a fresh game, as a save is replayed. */
export function replayDecisions(game, decisions) {
  for (const decision of decisions) {
    game.advanceAutomaticEvents();
    const applied = decision.kind === "choice" ? game.resolveChoice(decision.choice) : game.applyAction(decision.action);
    if (!applied) throw new Error(`Decision did not replay: ${JSON.stringify(decision)}`);
  }
  game.advanceAutomaticEvents();
  return game;
}
