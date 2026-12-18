/**
 * The session modes the Second Printing engine can play (docs/second-printing-bosses-plan.md, step 3a). This is the
 * engine's capability, not the edition policy: the policy (content/edition-policy.json `secondPrintingModes`) decides
 * which modes NEW matches deal in the Second Printing, and this list decides what a SAVED Second Printing session
 * replays on, so a save keeps replaying even if the policy later drops its mode. Tag Team and Free-for-All (Standard Clash,
 * the Six-Fighter Brawl included) are the plain Second Printing game with the mode's seats, teams and rosters
 * (cut-over plan M9). No imports, so the app's edition
 * helpers can read it without loading the engine. engine/game-factory.mjs builds the game for each of these modes.
 */
export const SECOND_PRINTING_ENGINE_MODES = /* @__PURE__ */ Object.freeze(["quick-duel", "dojo-drama", "tag-team", "standard-clash"]);

/** Whether the Second Printing engine can play this session mode at all. */
export const secondPrintingEngineRuns = (mode) => SECOND_PRINTING_ENGINE_MODES.includes(mode);
