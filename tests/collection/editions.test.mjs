// Editions: First Printing is the canonical game with no v1.7 modules; Second Printing is the combat-v3 pack on its own
// engine (the v1.7 module preview is retired). Every session is stamped with its edition and older saves are inferred
// from their table; the First Printing itself is retired (cut-over M12), so a First Printing save no longer restores
// (tests/engine/retired-matches.test.mjs) and a new table naming no printing deals the Second Printing
// (tests/collection/edition-policy.test.mjs covers the policy itself).
import test from "node:test";
import assert from "node:assert/strict";
import { editionOf, withEdition } from "../../app/play/editions.ts";
import { editionFor } from "../../app/play/edition-policy.ts";
import { STANDARD_EXPERIMENTS } from "../../app/play/standard-features.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { DAILY_TABLE } from "../../app/today/daily-bout.ts";
import { INCIDENTS } from "../../app/home/bulletin.ts";
import { ORIENTATION } from "../../app/learn/orientation.ts";
import { KATA_TABLE } from "../../app/learn/kata-problems.ts";
import { friendSetup } from "../../app/play/friend-duel.ts";
import { isRetiredSave } from "../../app/play/retired-match.ts";

const base = { tempo: true, locations: true, balancedMarket: true, houseRules: [] };
const setup = (table) => ({ mode: "quick-duel", seed: 41, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], rulesVersion: "test", table, difficulty: "certified" });

test("no edition switches on a v1.7 module: First Printing is canonical, Second Printing names its pack", () => {
  const withModule = { ...base, experiments: { modules: ["status-effects"] } };
  assert.equal("experiments" in withEdition(withModule, "first-printing"), false);
  assert.equal("experiments" in withEdition(withModule, "second-printing"), false, "the module preview is retired");
  assert.equal(withEdition(base, "second-printing").printing, "combat-v3");
  assert.equal("printing" in withEdition(withEdition(base, "second-printing"), "first-printing"), false);
  assert.equal(withEdition(base, "second-printing").tempo, true, "other table options are kept");
});

test("a new setup that asks for the First Printing is refused: its stamp, the Test Arena variant, v1.7 modules (cut-over M12)", () => {
  const refused = /The First Printing is retired/;
  assert.throws(() => new EngineSession({ ...setup(withEdition(base, "second-printing")), variant: "arena" }), refused, "the Test Arena variant");
  assert.throws(() => new EngineSession({ ...setup(withEdition(base, "first-printing")), variant: "arena" }), refused, "the Test Arena variant, no pack");
  assert.throws(() => new EngineSession({ ...setup(withEdition(base, "first-printing")), edition: "first-printing" }), refused, "a First Printing stamp");
  assert.throws(() => new EngineSession({ ...setup(withEdition(base, "second-printing")), edition: "first-printing" }), refused, "a First Printing stamp on the pack");
  assert.throws(() => new EngineSession(setup({ ...base, experiments: { modules: ["status-effects"] } })), refused, "a v1.7 module");
});

test("a Second Printing table in Tag Team or Free-for-All plays the Second Printing engine, labelled so (cut-over M9)", () => {
  const tag = { mode: "tag-team", seed: 9, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], rosters: [["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"], ["DDB-CHR-CORE-006", "DDB-CHR-CORE-007", "DDB-CHR-CORE-008"]], humanSeats: [], rulesVersion: "test", table: withEdition(base, "second-printing"), difficulty: "certified" };
  const brawl = { mode: "standard-clash", seed: 9, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006", "DDB-CHR-CORE-010", "DDB-CHR-CORE-012", "DDB-CHR-CORE-014", "DDB-CHR-CORE-016"], humanSeats: [], rulesVersion: "test", table: withEdition(base, "second-printing"), difficulty: "certified" };
  for (const setup of [tag, brawl]) {
    const session = new EngineSession(setup);
    assert.equal(session.setup.edition, "second-printing", setup.mode);
    assert.equal(session.game.constructor.name, "SecondPrintingGame", setup.mode);
    assert.equal(session.game.players.length, setup.fighters.length);
  }
});

test("an older module-preview save (full v1.7 module set on its table) keeps its label but is retired: it no longer restores", () => {
  const preview = { ...base, experiments: { modules: [...STANDARD_EXPERIMENTS.modules] } };
  const legacy = { mode: "tag-team", seed: 12, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], rosters: [["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"], ["DDB-CHR-CORE-006", "DDB-CHR-CORE-007", "DDB-CHR-CORE-008"]], humanSeats: [], rulesVersion: "test", table: preview, difficulty: "certified", edition: "second-printing" };
  // No module-preview table can be dealt any more (a new one is refused), so the save is written as it was stored.
  assert.throws(() => new EngineSession(legacy), /The First Printing is retired/);
  const saved = { format: 1, setup: legacy, decisions: [] };
  assert.equal(editionOf(saved.setup), "second-printing", "the save keeps its label");
  // First Printing cards with v1.7 modules: the Second Printing engine never played it, so it is retired (cut-over M12).
  assert.equal(isRetiredSave(saved), true);
  assert.equal(EngineSession.restore(saved), null);
  const { edition: _label, ...unlabelled } = saved.setup;
  assert.equal(editionOf(unlabelled), "second-printing", "an unlabelled preview save is still read as one");
  assert.equal(EngineSession.restore({ ...saved, setup: unlabelled }), null, "and refused all the same");
});

test("every session is stamped with its edition, and an unlabelled older save is inferred from its table", () => {
  // A NEW table that names no printing deals the Second Printing (cut-over M12); only a saved setup is inferred.
  assert.equal(new EngineSession(setup(withEdition(base, "first-printing"))).setup.edition, "second-printing");
  assert.equal(new EngineSession(setup(withEdition(base, "first-printing"))).game.constructor.name, "SecondPrintingGame");
  assert.equal(new EngineSession(setup(withEdition(base, "second-printing"))).setup.edition, "second-printing");
  // One module (the Card Forge's status layer) is still a First Printing table; Second Printing names its card pack,
  // and older saves switched on the whole standard set.
  assert.equal(editionOf({ table: { experiments: { modules: ["status-effects"] } } }), "first-printing");
  assert.equal(editionOf({ table: withEdition(base, "second-printing") }), "second-printing");
  assert.equal(editionOf({ table: { experiments: { modules: [...STANDARD_EXPERIMENTS.modules] } } }), "second-printing", "an older module-preview save");
  assert.equal(editionOf({ mode: "tag-team", table: withEdition(base, "second-printing") }), "second-printing", "the pack plays Tag Team");
  assert.equal(editionOf({ mode: "quick-duel", variant: "arena", table: withEdition(base, "second-printing") }), "first-printing", "the Test Arena never plays the pack");
  assert.equal(editionOf({ table: {} }), "first-printing");
  assert.equal(editionOf({ edition: "nonsense", table: {} }), "first-printing");
});

test("an older Second Printing save without an edition label restores and plays exactly as before; an unlabelled First Printing one is retired", () => {
  const session = new EngineSession(setup(withEdition(base, "second-printing")));
  session.stepBots(40);
  const saved = session.save();
  const { edition: _label, ...unlabelled } = saved.setup;
  const restored = EngineSession.restore({ ...saved, setup: unlabelled });
  assert.equal(restored.setup.edition, "second-printing");
  assert.deepEqual(restored.game.players.map((seat) => [seat.hp, seat.hand.length, seat.focus]), session.game.players.map((seat) => [seat.hp, seat.hand.length, seat.focus]));
  // An unlabelled setup with no card pack predates the Second Printing: it is read as First Printing and refused.
  const old = { ...setup(withEdition(base, "first-printing")), tableRevision: 1 };
  assert.equal(editionOf(old), "first-printing");
  assert.equal(EngineSession.restore({ format: 1, setup: old, decisions: [] }), null);
});

test("with the switch on, shared events deal the Second Printing; friend matches carry their edition", () => {
  const tables = [["daily", DAILY_TABLE], ["orientation", ORIENTATION.table], ["kata", KATA_TABLE], ...INCIDENTS.map((incident) => ["incident", incident.table])];
  for (const [activity, table] of tables) assert.equal(editionOf({ table: withEdition(table, editionFor(activity)) }), "second-printing", activity);
  const friend = (edition) => friendSetup({ seed: 3, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], rulesVersion: "t", id: "x", kind: "postcard", edition });
  assert.equal(friend(undefined).edition, "first-printing", "older invites have no edition");
  assert.equal(editionOf(friend("second-printing")), "second-printing");
});

test("Second Printing Quick Duel plays the redesigned cards on their own engine, and replays exactly", async () => {
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const table = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [], cardPool: ["DDB-ATK-CORE-001"] }, "second-printing");
  assert.equal(table.printing, "combat-v3");
  const session = new EngineSession({ mode: "quick-duel", seed: 21, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002"], humanSeats: [], rulesVersion: "test", table, difficulty: "certified" });
  assert.equal(session.game.constructor.name, "SecondPrintingGame");
  assert.equal(session.setup.table.cardPool, null, "the preview Market is every card that runs, not the collection");
  assert.ok(session.game.market.every((card) => card.edition === "second-printing"));
  for (let step = 0; step < 600 && session.game.winner === null; step += 1) session.stepBots(200);
  assert.notEqual(session.game.winner, null);
  const replay = EngineSession.restore(session.save());
  assert.equal(replay.game.winner, session.game.winner);
  const unnamed = new EngineSession({ mode: "quick-duel", seed: 21, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002"], humanSeats: [], rulesVersion: "test", table: withEdition({ tempo: true }, "first-printing") });
  assert.equal(unnamed.game.constructor.name, "SecondPrintingGame", "a new table naming no printing deals the Second Printing");
});
