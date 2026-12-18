// Orientation Day: the guided first match. The match is the first-match tour's table (content/tours/first-match.json,
// app/learn/tour/first-match.ts) and the spotlight tour (app/learn/tour) teaches it step by step; this file names the match the
// way the rest of the site launches special matches. Pure.
import { FIRST_MATCH, firstMatchPosition, orientationDummy, type FirstMatch } from "./tour/first-match.ts";

export const ORIENTATION = {
  fighterId: FIRST_MATCH.fighterId, // Sensei Ducktape: steady stats, and the fighter with a full pose set
  opponentId: FIRST_MATCH.opponent.catalogId, // the Orientation model of the Crash Test Dummy
  seed: FIRST_MATCH.seed, // the player moves first, with two Attacks and three Defenses in the opening hand
  difficulty: FIRST_MATCH.difficulty,
  // Fewer moving parts for a first match: no Tempo, no scene changes. Everything else is the real game.
  table: FIRST_MATCH.table,
} as const;

/** The parts of the setup that make the tutorial table: the plain Dummy (not in the catalog) and the stacked draws. */
export const orientationSetup = (match: FirstMatch = FIRST_MATCH) => ({ characterCards: [orientationDummy(match)], position: firstMatchPosition(match) });

/**
 * Orientation Day's two fighters, for pictures (Home's lead): the player's fighter by catalog ID, and the opponent the match
 * itself fights, from the same content entry: its name, stats and picture folder (the tutorial Dummy is not in the catalog).
 */
export const orientationCast = (match: FirstMatch = FIRST_MATCH) => ({
  fighterId: match.fighterId,
  guest: { name: match.opponent.name, stats: match.opponent.stats, cutout: match.opponent.cutout },
});
