// The Forge Five (app/forge/forge-five.ts): which matches add the player's starred forged cards to the Market, how many
// slots a Clearance Level opens (content/packs.json forge-slot rewards). What a finished match says about them is
// tests/forge/forge-ledger.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blankDesign, cleanDesign } from "../../app/forge/card-forge.ts";
import { emptyBinder, saveDesign, toggleFive } from "../../app/forge/forge-binder.ts";
import { FORGE_FIVE_POLICY, FORGE_MARKET, forgeFiveHand, forgeFiveSitsOut, forgeSlots, nextSlotLine, slotsLine, withForgeFive, withForgeFiveOnMat } from "../../app/forge/forge-five.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { economy } from "../../app/career/career.ts";
import { withEdition } from "../../app/play/editions.ts";

const policy = JSON.parse(readFileSync(new URL("../../content/edition-policy.json", import.meta.url), "utf8"));
const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const ACTIVITIES = Object.keys(policy.activities);
/** A Second Printing table: every match deals it, and it is the only one that plays forged cards (cut-over M12). */
const TABLE = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
let seed = 1;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const design = (name, patch = {}) => cleanDesign({ ...blankDesign(), name, ...patch });

/** A binder with these designs, all starred, and the hand the open slots give. */
function handOf(designs, open = 5) {
  let binder = emptyBinder();
  for (const entry of designs) binder = saveDesign(binder, entry, { now: "2026-12-06T00:00:00Z", random }).binder;
  for (const entry of [...binder.designs].reverse()) binder = toggleFive(binder, entry.uid, open).binder;
  return { binder, hand: forgeFiveHand(binder, { ...forgeSlots(null), open }) };
}
const { hand: THREE } = handOf([design("Stapler Parry", { kind: "Defense", effects: [{ id: "counter", amount: 2 }] }), design("Overtime Uppercut"), design("Inbox Zero", { kind: "Kata" })]);
const career = (merit) => ({ ...economy.newCareer({ profileId: "p", createdAt: "2026-12-06T00:00:00Z", rngSeed: 3 }), merit });

test("the policy is data: every activity is either in or out, and the shared ones are out", () => {
  for (const activity of ACTIVITIES) assert.ok(FORGE_FIVE_POLICY.activities.includes(activity) !== FORGE_FIVE_POLICY.excluded.includes(activity), `${activity} is listed exactly once`);
  for (const shared of ["daily", "incident", "orientation", "exam", "kata", "weekly", "case", "friend", "forge"]) assert.ok(FORGE_FIVE_POLICY.excluded.includes(shared), shared);
  assert.deepEqual(FORGE_MARKET, { copiesEach: 1, openingRow: 1, maxCards: 5 });
});

test("walking every activity: excluded ones never get customCards; included ones do, unless the switch is off or nothing is starred", () => {
  for (const activity of ACTIVITIES) {
    const table = withForgeFive(activity, TABLE, THREE);
    if (FORGE_FIVE_POLICY.excluded.includes(activity)) { assert.equal(table, TABLE, `${activity} stays as it is`); continue; }
    assert.equal(forgeFiveSitsOut(activity, TABLE, THREE), null, activity);
    assert.equal(table.customCards.length, 3, activity);
    assert.equal(table.customCardPlacement, "market", activity);
    assert.match(table.customCards[0].catalogId, /^FORGE-[A-Z0-9]{8}$/);
    assert.equal("experiments" in table, false, `${activity}: statuses are built in, no experiment`);
    assert.equal(withForgeFive(activity, TABLE, { ...THREE, on: false }), TABLE, `${activity}: switch off`);
    assert.equal(withForgeFive(activity, TABLE, { specs: [], on: true }), TABLE, `${activity}: nothing starred`);
  }
});

test("a table the Second Printing does not deal never gets them (cut-over M12: no First Printing path)", () => {
  const retired = withEdition(TABLE, "first-printing");
  assert.equal(forgeFiveSitsOut("play", retired, THREE), "printing");
  assert.equal(withForgeFive("play", retired, THREE), retired);
});

test("on the Play mat, the player's own match adds the five; an event launch or a resumed match never does", () => {
  const table = TABLE;
  assert.equal(withForgeFiveOnMat(table, { mode: "quick-duel" }, THREE).customCards.length, 3);
  for (const kind of ["daily", "orientation", "exam", "kata", "incident", "case", "forge", "story"]) assert.equal(withForgeFiveOnMat(table, { mode: "quick-duel", event: { kind } }, THREE), table, kind);
  assert.equal(withForgeFiveOnMat(table, "resume", THREE), table);
});

test("slots open on the Clearance Level track with the Forge at Level 7, then 12, 17, 22 and 27, as forge-slot rewards in the data", () => {
  const rewards = packs.levelTrack.levels.flatMap((level) => level.rewards.filter((reward) => reward.kind === "forge-slot").map((reward) => [level.level, reward.slot]));
  assert.deepEqual(rewards, [[7, 1], [12, 2], [17, 3], [22, 4], [27, 5]]);
  assert.deepEqual(forgeSlots(null), { open: 1, total: 5, next: { slot: 2, level: 12 }, levels: [7, 12, 17, 22, 27] });
  const levelMerit = (level) => packs.levelTrack.levels.find((entry) => entry.level === level).meritTotal;
  assert.equal(forgeSlots(career(levelMerit(12) - 1)).open, 1);
  assert.equal(forgeSlots(career(levelMerit(12))).open, 2);
  assert.equal(forgeSlots(career(levelMerit(26))).open, 4);
  assert.equal(forgeSlots(career(levelMerit(27))).next, null);
  assert.equal(slotsLine(1, forgeSlots(null)), "Forge slots 1 of 1");
  assert.equal(nextSlotLine(forgeSlots(null)), "Slot 2 at Clearance Level 12");
  assert.equal(nextSlotLine(forgeSlots(career(levelMerit(27)))), null);
});

test("only the open slots reach the Market: one slot, one card, however many are starred", () => {
  const { binder } = handOf([design("A"), design("B"), design("C")]);
  assert.equal(binder.five.length, 3);
  assert.equal(forgeFiveHand(binder, forgeSlots(null)).specs.length, 1);
  assert.equal(withForgeFive("play", TABLE, forgeFiveHand(binder, forgeSlots(null))).customCards.length, 1);
});

test("every Play format with the Forge Five plays to the end, and either side can buy them", () => {
  const fighters = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003", "DDB-CHR-CORE-004"];
  const table = withForgeFive("play", TABLE, THREE);
  const setups = [
    { mode: "quick-duel", fighters: fighters.slice(0, 2) },
    { mode: "standard-clash", fighters: fighters.slice(0, 3) },
    { mode: "tag-team", fighters: [fighters[0], fighters[3]], rosters: [fighters.slice(0, 3), [fighters[3], fighters[1], fighters[2]]] },
    { mode: "dojo-drama", fighters: [fighters[0]], rosters: [fighters.slice(0, 3)] },
  ];
  for (const setup of setups) {
    const session = new EngineSession({ ...setup, seed: 7, humanSeats: [], rulesVersion: "test", difficulty: "certified", table });
    assert.equal(session.game.data.edition, "second-printing", `${setup.mode} deals the Second Printing`);
    assert.ok(session.game.market.some((card) => card.custom), `${setup.mode}: a forged card in the opening row`);
    for (let guard = 0; guard < 4000 && session.game.winner === null; guard += 1) session.stepBots(200);
    assert.notEqual(session.game.winner, null, `${setup.mode} finishes`);
  }
});

test("a Forge Five table records and replays: a new one at the current table revision, an older one with its fixed Market caps", async () => {
  const { TABLE_REVISION, currentSetup } = await import("../../app/mat/engine-session.ts");
  const table = { ...withForgeFive("play", TABLE, THREE), cardPool: null };
  const setup = { mode: "quick-duel", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002"], seed: 11, humanSeats: [], rulesVersion: "test", difficulty: "certified", table };
  const snapshot = (session) => JSON.stringify({ round: session.game.round, winner: session.game.winner, market: session.game.market.map((card) => card.instanceId), players: session.game.players.map((seat) => [seat.hp, seat.focus, seat.hand.map((card) => card.instanceId), seat.deck.length]) });
  const session = new EngineSession(setup);
  assert.equal(session.setup.tableRevision, TABLE_REVISION);
  assert.equal("balancedMarketCaps" in session.setup.table, false, "a new balanced table widens its caps");
  assert.equal(session.setup.table.customCardPlacement, "market");
  for (let beat = 0; beat < 80 && !session.over; beat += 1) session.stepBots();
  const restored = EngineSession.restore(JSON.parse(JSON.stringify(session.save())));
  assert.ok(restored);
  assert.equal(snapshot(restored), snapshot(session));
  // A Forge Five table saved before table revision 3 keeps its forged cards and the older fixed caps.
  const older = currentSetup({ ...setup, tableRevision: 2 });
  assert.equal(older.table.balancedMarketCaps, "fixed");
  assert.deepEqual(older.table.customCards, table.customCards);
  assert.equal(older.table.customCardPlacement, "market");
  const oldSession = new EngineSession({ ...setup, tableRevision: 2 });
  for (let beat = 0; beat < 80 && !oldSession.over; beat += 1) oldSession.stepBots();
  const oldRestored = EngineSession.restore(JSON.parse(JSON.stringify(oldSession.save())));
  assert.equal(snapshot(oldRestored), snapshot(oldSession));
  assert.ok(oldSession.game.market.concat(oldSession.game.marketDeck).some((card) => card.custom), "the forged cards are still in its Market");
});
