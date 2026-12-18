// The Boss host's marker ledger (docs/second-printing-bosses-plan.md, step 2): the lasting changes a Boss card leaves
// behind ("the next Boss Attack gets +1", "until the next Honor the Boss gets +1 DEF", "each player's next Attack against
// the Boss is marked"). Pure functions over a plain array, so the ledger is saved and replayed with the game.
//
// A marker is { key, kind, amount, expires, round, bossTurn, playerId?, threshold?, flag? }:
//   key        the card that made it and what it changes; a new marker with the same key replaces the old one
//              ("this does not stack with itself" / "with copies of this card");
//   expires    "nextHonor" (lives while the round it was made in lasts: the next Honor starts the next round) or
//              "currentBossTurnEnd" (lives while the Boss Turn it was made in lasts).
// Kinds (MARK): the next Boss Attack's Power or Piercing (taken by that Attack), every Boss Attack's Power, the Boss's
// DEF, a player's next Attack against the Boss (taken by it), and a player's flag.

export const MARK = /* @__PURE__ */ Object.freeze({
  nextBossAttackPower: "nextBossAttackPower",
  nextBossAttackPiercing: "nextBossAttackPiercing",
  bossAttackPower: "bossAttackPower",
  bossDefense: "bossDefense",
  playerNextAttack: "playerNextAttack",
  playerFlag: "playerFlag",
});

/** `now` is { round, bossTurn }: the game's round and the serial of the Boss Turn in progress (null between turns). */
const lives = (mark, now) => mark.expires === "currentBossTurnEnd" ? mark.bossTurn !== null && mark.bossTurn === now.bossTurn : mark.round === now.round;

/** The ledger without the markers that have expired. */
const liveMarks = (marks, now) => marks.filter((mark) => lives(mark, now));

/** The ledger with this marker placed (replacing one with the same key). */
export const placeMark = (marks, now, mark) => [...liveMarks(marks, now).filter((entry) => entry.key !== mark.key), { ...mark, round: now.round, bossTurn: now.bossTurn }];

const matches = (mark, kind, playerId) => mark.kind === kind && (playerId === undefined || mark.playerId === playerId);

/** The live markers of a kind (for one player, when given). */
export const marksOf = (marks, now, kind, playerId) => liveMarks(marks, now).filter((mark) => matches(mark, kind, playerId));

/** Their total amount. */
export const markTotal = (marks, now, kind, playerId) => marksOf(marks, now, kind, playerId).reduce((total, mark) => total + mark.amount, 0);

/** Take the live markers of a kind out of the ledger: { taken, marks }. */
export function takeMarks(marks, now, kind, playerId) {
  const live = liveMarks(marks, now);
  return { taken: live.filter((mark) => matches(mark, kind, playerId)), marks: live.filter((mark) => !matches(mark, kind, playerId)) };
}
