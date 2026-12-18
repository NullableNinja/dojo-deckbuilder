// Builds the Second Printing game for a table mode, and says what (if anything) still keeps a mode from being dealt.
import { SecondPrintingGame } from "./game.mjs";
import { bossReadiness, plannedFightReasons, SecondPrintingBossGame } from "./bosses/boss-game.mjs";
import { SecondPrintingBossV2Game } from "./bosses/boss-v2-game.mjs";
import { BOSS_RULES_REVISION_V3, SecondPrintingBossV3Game } from "./bosses/boss-v3-game.mjs";
import { SECOND_PRINTING_ENGINE_MODES } from "./table-modes.mjs";

/**
 * The Second Printing engine for each mode it plays (engine/table-modes.mjs): the game class, and what still
 * keeps the mode from being dealt on given Second Printing data (empty when it can be). A Boss fight waits for its whole
 * ladder to run (bossReadiness) and for every fight content plans by catalog ID (`bossFights`: Story Mode elites, Case
 * Files) to be dealable (plannedFightReasons); Quick Duel, Tag Team and Free-for-All wait for nothing.
 */
const SECOND_PRINTING_ENGINES = /* @__PURE__ */ Object.freeze({
  "quick-duel": { Game: SecondPrintingGame, readiness: () => [] },
  "dojo-drama": { Game: SecondPrintingBossGame, readiness: (data, { bossFights = [] }) => [...bossReadiness(data), ...bossFights.flatMap((fight) => plannedFightReasons(data, fight))] },
  // The plain game seats the mode's players, rosters and teams; nothing beyond Quick Duel's cards is needed.
  "tag-team": { Game: SecondPrintingGame, readiness: () => [] },
  "standard-clash": { Game: SecondPrintingGame, readiness: () => [] },
});
if (Object.keys(SECOND_PRINTING_ENGINES).join() !== SECOND_PRINTING_ENGINE_MODES.join()) throw new Error("engine/table-modes.mjs and the Second Printing engines disagree");

function secondPrintingEngine(mode) {
  const engine = SECOND_PRINTING_ENGINES[mode];
  if (!engine) throw new Error(`The Second Printing engine does not play the ${mode} mode`);
  return engine;
}

/**
 * Build the Second Printing engine for a session mode (Quick Duel when the config names none): the Boss seat for
 * dojo-drama (revision 2 or 3 when the config is stamped `bossRevision: 2` or `3`), the plain Second Printing game otherwise. `data` comes from createSecondPrintingData.
 */
export function createSecondPrintingModeGame(data, config = {}) {
  const { Game } = secondPrintingEngine(config.mode ?? "quick-duel");
  // A Boss fight stamped with a Boss rules revision plays that revision (docs/boss-encounter-v2.md); unstamped, the original.
  if (Game === SecondPrintingBossGame && config.bossRevision === BOSS_RULES_REVISION_V3) return new SecondPrintingBossV3Game(data, config);
  if (Game === SecondPrintingBossGame && config.bossRevision !== undefined) return new SecondPrintingBossV2Game(data, config);
  return new Game(data, config);
}

/**
 * What still keeps each Second Printing mode from being dealt on this data, by mode (an empty list: it can be).
 * `content.bossFights` lists the Boss fights content plans by catalog ID (`{ name, bossProfiles, stages?, encounters? }`).
 */
export const secondPrintingReadiness = (data, content = {}) => Object.fromEntries(SECOND_PRINTING_ENGINE_MODES.map((mode) => [mode, secondPrintingEngine(mode).readiness(data, content)]));
