// The browser's engine session: computer seats play legal moves, and setup + decisions
// replays to the identical game (save/resume, and later peer-to-peer lockstep).
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";

const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const setup = (seed, humanSeats = []) => ({ mode: "quick-duel", seed, fighters: [fighters[0], fighters[5]], humanSeats, rulesVersion: "test" });
const snapshot = (session) => JSON.stringify({ round: session.game.round, phase: session.game.phase, winner: session.game.winner, players: session.game.players.map((seat) => [seat.hp, seat.xp, seat.focus, seat.hand.map((card) => card.instanceId), seat.deck.length]) });

test("two computer seats play a Quick Duel to a winner", () => {
  const session = new EngineSession(setup(7));
  for (let beat = 0; beat < 5000 && !session.over; beat += 1) session.stepBots();
  assert.notEqual(session.game.winner, null);
  assert.equal(session.stuck, null);
});

test("a saved session replays to the identical game", () => {
  const session = new EngineSession(setup(21));
  for (let beat = 0; beat < 60 && !session.over; beat += 1) session.stepBots();
  const saved = JSON.parse(JSON.stringify(session.save()));
  const restored = EngineSession.restore(saved);
  assert.ok(restored);
  assert.equal(snapshot(restored), snapshot(session));
  assert.ok(saved.decisions.length > 20);
});

test("the human seat is never moved by the computer", () => {
  const session = new EngineSession(setup(3, [0]));
  for (let beat = 0; beat < 50 && !session.humanToAct(); beat += 1) session.stepBots();
  assert.ok(session.humanToAct());
  const before = session.decisions.length;
  session.stepBots();
  assert.equal(session.decisions.length, before);
  const legal = session.legalFor(0);
  if (session.game.pendingChoice) assert.equal(session.game.pendingChoice.playerId, 0);
  else assert.ok(legal.length > 0);
});

test("a corrupted save does not replay", () => {
  const session = new EngineSession(setup(5));
  for (let beat = 0; beat < 20; beat += 1) session.stepBots();
  const saved = session.save();
  saved.decisions.splice(3, 0, { kind: "action", action: { type: "purchase", playerId: 0, cardId: "nope" } });
  assert.equal(EngineSession.restore(saved), null);
});

test("Tag Team and Boss Blitz sessions play to a winner and replay exactly", () => {
  const ids = fighters;
  for (const [mode, rosters] of [["tag-team", [ids.slice(0, 3), ids.slice(3, 6)]], ["dojo-drama", [ids.slice(6, 9)]]]) {
    const session = new EngineSession({ mode, seed: 13, fighters: rosters.map((roster) => roster[0]), rosters, humanSeats: [], rulesVersion: "test", difficulty: "certified" });
    for (let beat = 0; beat < 20000 && !session.over; beat += 1) session.stepBots();
    assert.notEqual(session.game.winner, null, mode);
    assert.equal(session.stuck, null, mode);
    const restored = EngineSession.restore(JSON.parse(JSON.stringify(session.save())));
    assert.ok(restored, mode);
    assert.equal(snapshot(restored), snapshot(session), mode);
  }
});

test("a balanced table set up before table revision 3 keeps its fixed Market price caps, in either printing", async () => {
  const { currentSetup, TABLE_REVISION } = await import("../../app/mat/engine-session.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const balanced = (seed, edition, tableRevision) => ({ ...setup(seed), table: withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [], cardPool: null }, edition), ...(tableRevision ? { tableRevision } : {}) });
  const marketIds = (session) => session.game.market.map((card) => card.catalogId).join();
  assert.equal(TABLE_REVISION, 6);
  for (const edition of ["first-printing", "second-printing"]) {
    assert.equal(currentSetup(balanced(1, edition, 2)).table.balancedMarketCaps, "fixed", `an older ${edition} balanced table keeps fixed caps`);
    assert.equal(currentSetup(balanced(1, edition)).table.balancedMarketCaps, "fixed", `an unrevised ${edition} save keeps fixed caps`);
    const unbalanced = { ...balanced(1, edition, 2), table: { ...balanced(1, edition).table, balancedMarket: false } };
    assert.equal("balancedMarketCaps" in currentSetup(unbalanced).table, false, "an unbalanced table has nothing to keep");
    // A First Printing save is retired (cut-over M12): it is upgraded on paper but never rebuilt.
    if (edition === "first-printing") { assert.equal(EngineSession.restore({ format: 1, setup: balanced(1, edition, 2), decisions: [] }), null); continue; }
    let differs = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const fresh = new EngineSession(balanced(seed, edition));
      assert.equal(fresh.setup.tableRevision, TABLE_REVISION);
      assert.equal("balancedMarketCaps" in fresh.setup.table, false, "a new table widens its caps");
      const old = EngineSession.restore({ format: 1, setup: balanced(seed, edition, 2), decisions: [] });
      // The older save also keeps the canonical starters (revision 6); only the caps are under test here.
      const kept = edition === "second-printing" ? { starters: "canonical" } : {};
      const narrow = new EngineSession({ ...balanced(seed, edition), table: { ...balanced(seed, edition).table, balancedMarketCaps: "fixed", ...kept } });
      assert.equal(marketIds(old), marketIds(narrow), `an older ${edition} save deals the older row (seed ${seed})`);
      assert.equal(marketIds(new EngineSession(balanced(seed, edition, 2))), marketIds(narrow), "a setup stamped with an older revision plays it, restored or not");
      if (marketIds(fresh) !== marketIds(narrow)) differs += 1;
    }
    assert.ok(differs > 0, `the widened caps change some ${edition} opening rows`);
  }
});

test("a Second Printing table set up before table revision 4 plays without Combo learning; a new one learns Combos", async () => {
  const { currentSetup, TABLE_REVISION } = await import("../../app/mat/engine-session.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const table = (edition, tableRevision) => ({ ...setup(5), table: withEdition({ tempo: true, locations: true, balancedMarket: false, houseRules: [], cardPool: null }, edition), ...(tableRevision ? { tableRevision } : {}) });
  assert.equal(currentSetup(table("second-printing", 3)).table.learnedCombos, "off", "an older Second Printing save keeps Combo learning off");
  assert.equal("learnedCombos" in currentSetup(table("first-printing", 3)).table, false, "the First Printing has nothing to keep");
  const fresh = new EngineSession(table("second-printing"));
  assert.equal(fresh.setup.tableRevision, TABLE_REVISION);
  assert.equal("learnedCombos" in fresh.setup.table, false);
  assert.ok(fresh.game.comboRules, "a new Second Printing table learns Combos");
  assert.equal(EngineSession.restore({ format: 1, setup: table("second-printing", 3), decisions: [] }).game.comboRules, null, "an older save rebuilds without it");
});

test("a Second Printing table set up at table revision 4 keeps the first Combo learning rules; a new one has the calmer offers", async () => {
  const { currentSetup } = await import("../../app/mat/engine-session.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const table = (edition, tableRevision) => ({ ...setup(5), table: withEdition({ tempo: true, locations: true, balancedMarket: false, houseRules: [], cardPool: null }, edition), ...(tableRevision ? { tableRevision } : {}) });
  assert.equal(currentSetup(table("second-printing", 4)).table.learnedCombos, "v1", "a revision 4 save keeps the first rules");
  assert.equal(currentSetup(table("second-printing", 3)).table.learnedCombos, "off", "an older one still learns nothing");
  assert.equal("learnedCombos" in currentSetup(table("first-printing", 4)).table, false);
  const restored = EngineSession.restore({ format: 1, setup: table("second-printing", 4), decisions: [] });
  assert.equal(restored.game.comboRules.breakthrough.offer, "prompt");
  assert.equal(new EngineSession(table("second-printing")).game.comboRules.breakthrough.offer, "quiet");
});

test("a Second Printing table deals the rewritten starters; one set up before table revision 6 keeps the canonical starters and replays", async () => {
  const { currentSetup, TABLE_REVISION } = await import("../../app/mat/engine-session.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const table = (edition, tableRevision) => ({ ...setup(5), table: withEdition({ tempo: true, locations: true, balancedMarket: false, houseRules: [], cardPool: null }, edition), ...(tableRevision ? { tableRevision } : {}) });
  assert.equal(TABLE_REVISION, 6);
  assert.equal(currentSetup(table("second-printing", 5)).table.starters, "canonical", "an older Second Printing save keeps its starters");
  assert.equal("starters" in currentSetup(table("first-printing", 5)).table, false, "the First Printing has nothing to keep");
  const starterOf = (session) => session.game.players[0].deck.concat(session.game.players[0].hand).find((card) => card.cardType === "Starter" && card.zone === "High");
  const fresh = new EngineSession(table("second-printing"));
  assert.equal("starters" in fresh.setup.table, false);
  assert.equal(starterOf(fresh).edition, "second-printing", "a new table deals the Second Printing starter");
  assert.ok(fresh.game.data.secondPrinting.programs.get(starterOf(fresh).catalogId), "with its program");
  const older = new EngineSession(table("second-printing", 5));
  assert.equal(starterOf(older).edition, undefined, "an older table deals the canonical starter");
  assert.equal(older.game.data.secondPrinting.programs.get(starterOf(older).catalogId), undefined);
  for (let beat = 0; beat < 400 && !older.over; beat += 1) older.stepBots();
  const restored = EngineSession.restore(JSON.parse(JSON.stringify(older.save())));
  assert.ok(restored, "a revision 5 save rebuilds move for move");
  assert.equal(snapshot(restored), snapshot(older));
});
