// The engine's public entry for the app: one typed door (engine/index.d.ts) instead of 40 untyped module paths.
//
// Re-exports only: this file runs no code of its own, so importing it has no side effects (docs/cleanup/plan.md, the
// bundle-budget risk). It lists what the app uses today; app folders switch their imports to it one folder at a time
// (the Clean Code sweep lanes). Generic names from Story's chapter run and Saga are given a qualified alias here so the
// entry has no collisions. Keep it framework-free and deterministic like the rest of engine/.

// ---------- The game ----------
export { CANONICAL_STARTERS, createSecondPrintingData } from "./game.mjs";
export { createSecondPrintingModeGame } from "./game-factory.mjs";
export { cloneGame } from "./game-clone.mjs";
export { Rng } from "./rng.mjs";
export { applyPosition } from "./positions.mjs";
export { previewAttack, previewDefense } from "./preview.mjs";
export { HAND_WINDOWS, whyNotPlayableHand } from "./why-not.mjs";
export { analyzeDurability } from "./durability.mjs";
export { secondPrintingEngineRuns } from "./table-modes.mjs";
export { assistHouseRules } from "./table-options.mjs";
export { worldAllows, worldFlags, worldState, worldVariant } from "./world-flags.mjs";

// ---------- Seats and bots ----------
export { PERSON, autoController, autoStyle, controllerAt, controllerPolicies, isAuto, isPerson, sameController, turnSplit, validEntry, validateAutoStyles } from "./seat-control.mjs";
export { coachedPolicy, difficultyPolicy } from "./bots/difficulty.mjs";
export { DIFFICULTIES } from "./bots/difficulty-levels.mjs";
export { policyFor, seatedPolicy } from "./bout/policy.mjs";
export { cardScore } from "./bots/bots.mjs";

// ---------- Cards and content ----------
export { buildCustomProgramCard, customCardCost, customCardCostParts, customCardProblems, customEffectCost, marketRules, nearestPrintedCards } from "./custom-cards.mjs";
export { isDropInData, kataFormsWith, mergeById, withVoiceLines } from "./content/drop-ins.mjs";

// ---------- Economy ----------
export { CAREER_SCHEMA, createEconomy, economyCards } from "./economy/collection.mjs";
export { nextStamp, stampOf, stampsOf, usageKey } from "./economy/card-stamps.mjs";
export { accrueAway, collectSlip, fileSheet, markPresent, readAway, reportSeed, sheetReports, startSheet, validateAwayRules } from "./economy/away.mjs";
export { readPaidTimeOff } from "./economy/paid-time-off.mjs";
export { readTimesheet } from "./economy/timesheet.mjs";
export { createShop } from "./economy/shop.mjs";
export { ideaRule } from "./economy/earn-rules.mjs";
export { TOP_GRADE, UNLOCK_SEAL } from "./ladder/pay-grades.mjs";

// ---------- Runs (shared by Story and the Ladder) ----------
export { applyRunEffects, cashCost, dealRunEffects, describeEffects, mergeTwists, settleGamble, takeEdge } from "./run/effects.mjs";
export { dealEvent, duePayoff, secondBeat } from "./run/events.mjs";
export { LAYOUT_STEP, buildStops, dealLayouts, nextStopIndex } from "./run/ladder-path.mjs";
export { pickByWeight } from "./run/seeds.mjs";
export { applyTwist, bandOf, bossCaseFor, eliteTwistFor, localDateKey, noticeFor, reputationHp } from "./run/twists.mjs";

// ---------- Story ----------
export {
  bossPreview, createChapterRun, runReceipt,
  describe as describeChapterRun, legalActions as chapterLegalActions, replay as replayChapterRun, step as stepChapterRun,
} from "./story/chapter-run.mjs";
export {
  applyRenames, arcGrantKey, arcHandoff, carryChapterWins, carryFor, chapterStamp, chooseKeepsake, emptyArchive, emptySaga,
  mergeArchive, nextOnDocket, parseSaga, pendingHandoff, reassignRun, recordChapterResult, sagaSpine, takeHandoff,
  ARCHIVE_KEY as SAGA_ARCHIVE_KEY, SAGA_KEY, V1_BACKUP_KEY as SAGA_V1_BACKUP_KEY, V1_KEY as SAGA_V1_KEY, migrateV1 as migrateSagaV1,
} from "./story/saga.mjs";
export { conditionMet } from "./story/conditions.mjs";
export { companionsOf } from "./story/dice.mjs";
export { activeEventSets } from "./story/event-sets.mjs";
export { gambleShares } from "./story/events.mjs";
export { arcLedger } from "./story/ledger.mjs";
export { fileNight, nightShiftFor, nightsOf } from "./story/night-shift.mjs";
export { boutOdds, oddsChange, oddsKey } from "./story/odds.mjs";
export { indexPackage, resolveSpeaker } from "./story/package.mjs";
export { runFacts } from "./story/run-state.mjs";
export { sceneTree } from "./story/scenes.mjs";
export { autoChoreStep, autoPlayStep, recommendedOption, routineEvent, simBout } from "./story/sim.mjs";
export { spaceInfo } from "./story/spaces.mjs";
