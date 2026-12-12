// The Forge's performance ledger (app/forge/forge-ledger.ts): what each Forge Five card did in real matches, recorded once
// per match, one line per rules edition, with pride stamps awarded at their thresholds.
import test from "node:test";
import assert from "node:assert/strict";
import { blankDesign, cleanDesign } from "../../app/forge/card-forge.ts";
import { emptyBinder, entrySpec, saveDesign } from "../../app/forge/forge-binder.ts";
import { withForgeFive } from "../../app/forge/forge-five.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { allEditions, currentField, designRulesHash, emptyLedger, FORGE_STAMPS, fieldStrip, forgeLinesFromSession, forgeReceiptSentence, readLedgerFrom, recordForgeLines, rulesHash, stampEarned, writeLedgerTo } from "../../app/forge/forge-ledger.ts";

let seed = 11;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const AT = "2026-12-07T00:00:00Z";
const TABLE = { ...withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing"), cardPool: null };
const design = (name, patch = {}) => cleanDesign({ ...blankDesign(), name, ...patch });

function binderOf(designs) {
  let binder = emptyBinder();
  for (const entry of designs) binder = saveDesign(binder, entry, { now: AT, random }).binder;
  return binder;
}
const BINDER = binderOf([design("Overtime Uppercut", { power: 4 }), design("Stapler Parry", { kind: "Defense", power: 4, effects: [{ id: "counter", amount: 1 }] })]);
const SPECS = BINDER.designs.map(entrySpec);
const named = (name) => BINDER.designs.find((entry) => entry.design.name === name);
const UPPERCUT = named("Overtime Uppercut");
const PARRY = named("Stapler Parry");

/** A whole bot match with the two forged cards in the Market; seat 0 is "you". */
function playedSession(matchSeed) {
  const table = withForgeFive("play", TABLE, { specs: SPECS, on: true });
  const session = new EngineSession({ mode: "quick-duel", seed: matchSeed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002"], humanSeats: [], rulesVersion: "test", difficulty: "certified", table, career: false });
  for (let guard = 0; guard < 4000 && session.game.winner === null; guard += 1) session.stepBots(200);
  return session;
}

test("lines from a seeded session match counts taken by hand from its events and decisions", () => {
  const session = playedSession(21);
  const side = { seats: [0], won: session.game.winner === 0, auto: false };
  const lines = forgeLinesFromSession(session, side);
  assert.equal(Object.keys(lines).length, 2);
  let anyBought = false;
  for (const spec of SPECS) {
    const line = lines[spec.catalogId.slice(6)];
    const purchases = session.game.events.filter((event) => event.type === "purchase" && event.card === spec.catalogId);
    assert.equal(line.buys.you, purchases.filter((event) => event.player === 0).length, `${spec.name}: your buys`);
    assert.equal(line.buys.them, purchases.filter((event) => event.player !== 0).length, `${spec.name}: their buys`);
    const attacks = session.game.events.filter((event) => event.type === "attack");
    const stats = session.game.cardStats.get(spec.catalogId) ?? {};
    // A forged card reaches a deck only by being bought: its plays are its buyer's.
    const buyers = new Set(purchases.map((event) => event.player));
    if (buyers.size === 1) assert.equal(line.plays.you, buyers.has(0) ? stats.played ?? 0 : 0, `${spec.name}: your plays`);
    assert.equal(line.plays.you + line.plays.them, stats.played ?? 0, `${spec.name}: every play counted once`);
    assert.equal(line.damage, attacks.filter((event) => event.card === spec.catalogId).reduce((sum, event) => sum + Number(event.damage), 0), `${spec.name}: damage`);
    assert.equal(line.hash, rulesHash(spec));
    assert.equal(line.won, side.won);
    anyBought ||= purchases.length > 0;
  }
  assert.ok(anyBought, "the guaranteed opening-row card gets bought in this seed");
});

test("a match is recorded once, by its match id", () => {
  const session = playedSession(22);
  const lines = forgeLinesFromSession(session, { seats: [0], won: true, auto: false });
  const once = recordForgeLines(emptyLedger(), lines, "quick-duel:22:a+b", AT).ledger;
  const twice = recordForgeLines(once, lines, "quick-duel:22:a+b", AT);
  assert.equal(twice.ledger, once);
  assert.deepEqual(twice.awarded, []);
  const uid = UPPERCUT.uid;
  assert.equal(allEditions(twice.ledger, uid).matches, 1);
  assert.equal(recordForgeLines(once, lines, "quick-duel:23:a+b", AT).ledger.cards[uid].lines[lines[uid].hash].matches, 2);
});

/** A finished match's facts, by hand: the forged card's purchases, attacks and play count. */
const factsOf = (events, played, decisions = []) => ({ setup: { table: { customCards: [SPECS[0]], customCardPlacement: "market" } }, decisions, game: { events, cardStats: new Map([[SPECS[0].catalogId, { played }]]) } });
const UPPERCUT_ID = SPECS[0].catalogId;

test("a card only you bought was played by you, Reversals included; only they bought it, by them", () => {
  const reversal = { type: "attack", attacker: 0, defender: 1, card: UPPERCUT_ID, defense: null, damage: 2, reversal: true };
  const yours = forgeLinesFromSession(factsOf([{ type: "purchase", player: 0, card: UPPERCUT_ID }, reversal], 2), { seats: [0], won: false, auto: false });
  assert.deepEqual(Object.values(yours)[0].plays, { you: 2, them: 0 });
  const theirs = forgeLinesFromSession(factsOf([{ type: "purchase", player: 1, card: UPPERCUT_ID }], 3), { seats: [0], won: false, auto: false });
  assert.deepEqual(Object.values(theirs)[0].plays, { you: 0, them: 3 });
});

test("when both sides bought it, your Reversals, Practice and Attacks count as yours", () => {
  const events = [
    { type: "purchase", player: 0, card: UPPERCUT_ID }, { type: "purchase", player: 1, card: UPPERCUT_ID },
    { type: "attack", attacker: 0, defender: 1, card: UPPERCUT_ID, defense: null, damage: 2, reversal: true },
    { type: "attack", attacker: 1, defender: 0, card: UPPERCUT_ID, defense: null, damage: 3, reversal: false },
  ];
  const decisions = [
    { kind: "action", action: { type: "practice", playerId: 0, cardId: `${UPPERCUT_ID}#7` } },
    { kind: "action", action: { type: "play-attack", playerId: 1, cardId: `${UPPERCUT_ID}#9` } },
  ];
  const line = Object.values(forgeLinesFromSession(factsOf(events, 3, decisions), { seats: [0], won: true, auto: false }))[0];
  assert.deepEqual(line.plays, { you: 2, them: 1 });
});

test("a table without the Forge Five in its Market records nothing", () => {
  const session = { setup: { table: { customCards: SPECS } }, decisions: [], game: { events: [], cardStats: new Map() } };
  assert.deepEqual(forgeLinesFromSession(session, { seats: [0], won: true, auto: false }), {});
});

/** A hand-made line for one card. */
const lineFor = (entry, patch = {}) => ({ uid: entry.uid, hash: designRulesHash(entry.design), name: entry.design.name, won: true, auto: false, buys: { you: 1, them: 0 }, plays: { you: 1, them: 0 }, hits: 1, blocks: 0, damage: 4, prevented: 0, ...patch });

test("changing the mechanics starts a new line; renaming does not; the old line is kept", () => {
  const entry = UPPERCUT;
  let ledger = recordForgeLines(emptyLedger(), { [entry.uid]: lineFor(entry) }, "m1", AT).ledger;
  const renamed = { ...entry.design, name: "Overtime Haymaker", scene: { layers: [] } };
  assert.equal(designRulesHash(renamed), designRulesHash(entry.design), "name and art are not rules");
  const edited = { ...entry.design, power: 5 };
  assert.notEqual(designRulesHash(edited), designRulesHash(entry.design));
  ledger = recordForgeLines(ledger, { [entry.uid]: lineFor({ ...entry, design: edited }, { damage: 6 }) }, "m2", AT).ledger;
  assert.equal(currentField(ledger, entry.uid, edited).matches, 1, "since the last edit");
  assert.equal(currentField(ledger, entry.uid, entry.design).matches, 1, "the old edition kept");
  const all = allEditions(ledger, entry.uid);
  assert.equal(all.matches, 2);
  assert.equal(all.damage, 10);
  assert.equal(all.best.damage, 6);
});

test("stamps are awarded exactly at their thresholds, and only once", () => {
  const entry = UPPERCUT;
  for (const stamp of FORGE_STAMPS) {
    assert.match(stamp.ink, /^(ember|brass)$/, `${stamp.id} is never green`);
    // One match short of every threshold, then the match that reaches it.
    const [key, threshold] = Object.entries(stamp.when).sort((left, right) => right[1] - left[1])[0];
    const perMatch = lineFor(entry, { buys: { you: 1, them: 1 }, plays: { you: 1, them: 1 }, damage: 1, blocks: 1, won: true });
    let ledger = emptyLedger();
    let awardedAt = null;
    for (let match = 1; match <= threshold && awardedAt === null; match += 1) {
      const result = recordForgeLines(ledger, { [entry.uid]: perMatch }, `m${match}`, AT);
      ledger = result.ledger;
      if (result.awarded.some((award) => award.stamp.id === stamp.id)) awardedAt = match;
    }
    assert.equal(awardedAt, threshold, `${stamp.id} lands when ${key} reaches ${threshold}`);
    const field = currentField(ledger, entry.uid, entry.design);
    assert.ok(stampEarned(field, stamp));
    const again = recordForgeLines(ledger, { [entry.uid]: perMatch }, "again", AT);
    assert.equal(again.awarded.filter((award) => award.stamp.id === stamp.id).length, 0, `${stamp.id} only once`);
  }
});

test("the binder strip and the receipt line say it in words", () => {
  const [uppercut, parry] = [UPPERCUT, PARRY];
  let ledger = emptyLedger();
  ledger = recordForgeLines(ledger, { [uppercut.uid]: lineFor(uppercut) }, "m1", AT).ledger;
  ledger = recordForgeLines(ledger, { [uppercut.uid]: lineFor(uppercut, { won: false, buys: { you: 0, them: 1 }, plays: { you: 0, them: 2 } }) }, "m2", AT).ledger;
  assert.equal(fieldStrip(allEditions(ledger, uppercut.uid)), "2 matches · bought 2 (you 1) · played 3 · won 1 of 1 when played");
  assert.equal(fieldStrip(null), "Not in a match yet");
  const sentence = forgeReceiptSentence([
    lineFor(parry, { buys: { you: 0, them: 2 }, damage: 0, blocks: 6, plays: { you: 0, them: 6 } }),
    lineFor(uppercut, { buys: { you: 0, them: 0 }, plays: { you: 0, them: 0 }, damage: 0 }),
  ]);
  assert.equal(sentence, "Forge Five on the mat: they bought your Stapler Parry twice and it blocked 6 Attacks; Overtime Uppercut sat in the Market");
  assert.equal(forgeReceiptSentence([]), "");
});

test("the ledger reads and writes through storage, and a broken record reads as empty", () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const entry = UPPERCUT;
  const ledger = recordForgeLines(emptyLedger(), { [entry.uid]: lineFor(entry) }, "m1", AT).ledger;
  assert.equal(writeLedgerTo(storage, ledger).ok, true);
  assert.deepEqual(readLedgerFrom(storage), ledger);
  store.set("paper-fu:paper-fu-forge-field-v1", "{broken");
  assert.deepEqual(readLedgerFrom(storage), emptyLedger());
  assert.equal(writeLedgerTo({ getItem: () => null, setItem: () => { throw new Error("full"); } }, ledger).ok, false);
});
