// Seeded hands for the phone held sideways (docs/decisions/sideways-hand-sheets.md), as launch requests: a Quick Duel
// position (engine/positions.mjs) where the human seat goes first and holds exactly these cards, launched as practice
// like the lock positions (tests/fixtures/mat-lock-positions.mjs). scripts/check/sideways-mat.mjs and the PR's shots use
// them. The hand of 5 is Basic Jab, Wild Swing, Breathing Drill, Footwork Drill and Cover Up; the hand of 8 adds Basic
// Shin Kick, Basic Body Kick and High Guard. Wild Swing asks for its zone when declared: the mat's tallest common sheet.
import { positionLaunch } from "./mat-lock-positions.mjs";

const JAB = "DDB-STA-CORE-003", SHIN = "DDB-STA-CORE-004", BODY = "DDB-STA-CORE-002", BREATH = "DDB-STA-CORE-005";
const FOOT = "DDB-STA-CORE-008", WILD = "DDB-STA-CORE-011", COVER = "DDB-STA-CORE-007", HIGH_GUARD = "DDB-STA-CORE-009";

export const SIDEWAYS_HANDS = { 5: [JAB, WILD, BREATH, FOOT, COVER], 8: [JAB, SHIN, WILD, BREATH, FOOT, BODY, COVER, HIGH_GUARD] };

/** Where the card that asks for its zone (Wild Swing) sits in a hand, counted from 0 as the fan shows it. */
export const zoneCardIndex = (count) => SIDEWAYS_HANDS[count].indexOf(WILD);

/** The launch request that opens #play with the human holding the hand of `count` cards. */
export const sidewaysLaunch = (count) => positionLaunch({ seats: [{ hand: SIDEWAYS_HANDS[count] }, {}] });
