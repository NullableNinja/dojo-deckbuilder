// Seeded mid-match positions where a play locks the hand (mat-clunky PR 3), for tests and for the shots harness
// (scripts/probes/lock-launch.mjs writes them as launch requests). Each is an ordinary Quick Duel setup with a
// `position` (engine/positions.mjs): the human seat goes first (higher Speed) and holds only the cards the lock needs.
//   staple: Basic Jab (High) and Basic Shin Kick (Low); the computer holds Pinning Stance. The Jab is blocked, the
//           player is Stapled to High, and the Shin Kick is left with nothing to discard: STAPLED HIGH.
//   combo:  three Attacks, a Weapon equipped, Weaponized Serenity learned and a full Momentum meter: the Combo button
//           warns "Ends your Attacks this Yell", and using it leaves the Attacks ATTACKS DONE.
//   swan:   Swan Song's High Kick goes through the computer's Defense first; the lock lands after that choice.
export const LOCK_FIGHTERS = { human: "DDB-CHR-CORE-031", computer: "DDB-CHR-CORE-014" };
const TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };

export const LOCK_POSITIONS = {
  staple: { seats: [{ hand: ["DDB-STA-CORE-003", "DDB-STA-CORE-004"] }, { hand: ["DDB-DEF-PPR-001", "DDB-DEF-PPR-001", "DDB-DEF-PPR-001"] }] },
  combo: { seats: [{ hand: ["DDB-STA-CORE-003", "DDB-STA-CORE-004", "DDB-STA-CORE-003"], equipment: ["DDB-WPN-CORE-001"], combos: ["DDB-CMB-CORE-052"], momentum: 100 }, {}] },
  // swan: Swan Song plays a High Kick (Redundancy Axe Kick) that the computer defends; after it resolves, no more Attacks.
  swan: { seats: [{ hand: ["DDB-ATK-CORE-004", "DDB-STA-CORE-003", "DDB-STA-CORE-004"], combos: ["DDB-CMB-CORE-044"], momentum: 100 }, { hand: ["DDB-DEF-PPR-001", "DDB-DEF-PPR-001", "DDB-DEF-PPR-001"] }] },
};

/** A practice event the launch guard always lets through (app/play/launch-guard.ts): it pays nothing and keeps the
 *  position. A mode's own event would be refused on a save where that mode is still sealed, and drop the position. */
const PRACTICE = { kind: "forge", id: "lock-position", practice: true, context: { title: "Lock position (test fixture)", badge: "Practice only", facts: [] } };

/** The launch request (app/play/launch-queue.ts) that opens #play on any position (engine/positions.mjs) with these
 *  fighters and table, as practice. */
export function positionLaunch(position, seed = 21) {
  return { mode: "quick-duel", fighterId: LOCK_FIGHTERS.human, opponentId: LOCK_FIGHTERS.computer, seed, table: TABLE, difficulty: "certified", position, event: PRACTICE };
}

/** The launch request that opens #play on this lock position. */
export const lockLaunch = (name, seed = 21) => positionLaunch(LOCK_POSITIONS[name], seed);

/** The same setup for an EngineSession in a test: the human is seat 0. */
export const lockSetup = (name, seed = 21) => ({ mode: "quick-duel", seed, fighters: [LOCK_FIGHTERS.human, LOCK_FIGHTERS.computer], humanSeats: [0], table: TABLE, difficulty: "certified", position: LOCK_POSITIONS[name] });
