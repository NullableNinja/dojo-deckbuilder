// Retired matches (Second Printing cut-over M12, step 3a): the First Printing is gone, with no archive. A stored First
// Printing match (a save in progress, a replay code, a postcard or invite, an Incident Archive or Highlight Binder entry)
// never rebuilds a game; every place that would open one says so with the one shared message, and an entry can be taken
// out. The printing is read from the setup's stamp (app/play/editions.ts), never from card IDs. A Second Printing save still
// restores and replays exactly, and a NEW table that names no printing deals the Second Printing.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { STANDARD_EXPERIMENTS } from "../../app/play/standard-features.ts";
import { isRetiredSave, isRetiredSetup, RETIRED_MATCH_MESSAGE } from "../../app/play/retired-match.ts";
import { decodeMatchOutcome, decodeReplay, decodeReplayOutcome, decisionIndices, decisionsFromIndices, encodeBlob, encodeReplay, matchCodeRetired, REPLAY_PREFIX } from "../../app/replay/replay-code.ts";
import { decodeInvite, decodePostcard, decodePostcardOutcome, encodeInvite, encodePostcard, friendSetup, inviteRetired, POSTCARD_PREFIX } from "../../app/play/friend-duel.ts";
import { buildReel } from "../../app/replay/replay-reel.ts";
import { incidentReport } from "../../app/replay/incident-report.ts";
import { senseiReview } from "../../app/learn/sensei-review.ts";
import { finishUnattended } from "../../app/mat/auto-runner.ts";
import { setSaveBackend } from "../../app/platform/save-store.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] };
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"];
const setupIn = (edition, extra = {}) => ({ mode: "quick-duel", seed: 41, fighters: FIGHTERS, humanSeats: [0], rulesVersion: "test", table: withEdition(TABLE, edition), difficulty: "certified", ...extra });
/** First Printing saves as older versions of the game wrote them: stamped, unstamped (before editions), and a v1.7
 * module-preview table (First Printing cards with every module on, stamped Second Printing). */
const FIRST_PRINTING_SETUPS = {
  stamped: { ...setupIn("first-printing"), edition: "first-printing", tableRevision: 6 },
  unstamped: setupIn("first-printing"),
  "module preview": { ...setupIn("first-printing"), table: { ...TABLE, experiments: { modules: [...STANDARD_EXPERIMENTS.modules] } }, edition: "second-printing", tableRevision: 6 },
  "Boss fight": { ...setupIn("first-printing", { mode: "dojo-drama", rosters: [["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"]], fighters: ["DDB-CHR-CORE-001"] }), edition: "first-printing" },
};
const saveOf = (setup, decisions = [{ kind: "choice", optionId: "pass" }]) => ({ format: 1, setup, decisions });

function finishedSecondPrinting(seed = 21) {
  const session = new EngineSession({ ...setupIn("second-printing"), seed, humanSeats: [] });
  for (let step = 0; step < 3000 && !session.over; step += 1) session.stepBots(200);
  assert.ok(session.over);
  return session;
}
const sp = finishedSecondPrinting();
const spSaved = JSON.parse(JSON.stringify(sp.save()));

test("the message is one shared constant, written out nowhere else in the app", () => {
  assert.equal(RETIRED_MATCH_MESSAGE, "This match was played with retired cards and can't be replayed.");
  const files = readdirSync(new URL("../../app/", import.meta.url), { recursive: true }).filter((name) => /\.(ts|tsx)$/.test(name));
  const writers = files.filter((name) => readFileSync(new URL(`../../app/${name}`, import.meta.url), "utf8").includes("played with retired cards"));
  assert.deepEqual(writers, ["play/retired-match.ts"]);
});

test("a First Printing setup is told apart by its stamp (or, unstamped, its table), never restores, and never builds a game", () => {
  for (const [name, setup] of Object.entries(FIRST_PRINTING_SETUPS)) {
    assert.equal(isRetiredSetup(setup), true, name);
    assert.equal(isRetiredSave(saveOf(setup)), true, name);
    assert.equal(EngineSession.restore(saveOf(setup)), null, `${name}: no game is rebuilt`);
    assert.equal(EngineSession.restore(saveOf(setup, [])), null, `${name}: not even from the first bell`);
  }
  // The stamp decides, not the cards: the same fighters and table on the Second Printing are not retired.
  assert.equal(isRetiredSetup(setupIn("second-printing")), false);
  assert.equal(isRetiredSetup({ ...setupIn("second-printing"), edition: "second-printing" }), false);
  // A save with no setup at all is broken, not retired: its page keeps its own words.
  assert.equal(isRetiredSave({ format: 1, decisions: [] }), false);
  assert.equal(isRetiredSave(null), false);
});

test("a Second Printing save still restores and replays exactly", () => {
  assert.equal(isRetiredSave(spSaved), false);
  const restored = EngineSession.restore(spSaved);
  assert.ok(restored);
  assert.equal(restored.setup.edition, "second-printing");
  assert.deepEqual(restored.game.events, sp.game.events);
  assert.equal(restored.game.winner, sp.game.winner);
});

test("a NEW table that names no printing deals the Second Printing; a saved unstamped one is still read as First Printing", () => {
  const fresh = new EngineSession(setupIn("first-printing"));
  assert.equal(fresh.setup.edition, "second-printing");
  assert.equal(fresh.setup.table.printing, "combat-v3");
  assert.equal(fresh.game.constructor.name, "SecondPrintingGame");
  assert.equal(EngineSession.restore(saveOf(setupIn("first-printing"), [])), null, "the same setup as an old save is refused");
});

test("a First Printing replay code opens to the retired outcome; a broken code stays broken; a Second Printing code replays", async () => {
  const fpCode = await encodeBlob(REPLAY_PREFIX, { s: FIRST_PRINTING_SETUPS.stamped, i: "0123" });
  assert.equal(await decodeReplayOutcome(fpCode), "retired");
  assert.equal(await decodeReplay(fpCode), null, "older callers simply get nothing");
  assert.equal(await matchCodeRetired(fpCode), true);
  const unstamped = await encodeBlob(REPLAY_PREFIX, { s: FIRST_PRINTING_SETUPS.unstamped, i: "" });
  assert.equal(await decodeReplayOutcome(unstamped), "retired", "an unstamped old code is First Printing");
  for (const broken of ["nonsense", `${REPLAY_PREFIX}.z.AAAA`, await encodeBlob(REPLAY_PREFIX, { i: "0" })]) {
    assert.equal(await decodeReplayOutcome(broken), null, broken);
    assert.equal(await matchCodeRetired(broken), false, broken);
  }
  // No new First Printing code can be written, and no index list rebuilds one.
  assert.equal(await encodeReplay(saveOf(FIRST_PRINTING_SETUPS.stamped)), null);
  assert.equal(decisionIndices(saveOf(FIRST_PRINTING_SETUPS.stamped)), null);
  assert.equal(decisionsFromIndices(FIRST_PRINTING_SETUPS.unstamped, []), null);
  const spCode = await encodeReplay(spSaved);
  assert.equal(await matchCodeRetired(spCode), false);
  const back = await decodeReplayOutcome(spCode);
  assert.equal(back.decisions.length, spSaved.decisions.length);
  assert.deepEqual(EngineSession.restore(back).game.events, sp.game.events);
  assert.deepEqual((await decodeMatchOutcome(REPLAY_PREFIX, spCode)).saved.decisions, spSaved.decisions);
});

test("Fight a Friend: a First Printing postcard or invite is retired; a Second Printing one opens", async () => {
  const meta = { kind: "postcard", id: "d1", names: ["Host", "Guest"], orders: ["auto", "auto"] };
  const older = friendSetup({ seed: 7, fighters: FIGHTERS, rulesVersion: "v", id: "d1", kind: "postcard" });
  assert.equal(older.edition, "first-printing", "an invite without a printing predates editions");
  const fpCard = await encodeBlob(POSTCARD_PREFIX, { s: older, i: "", x: { m: meta, t: 1 } });
  assert.equal(await decodePostcardOutcome(fpCard), "retired");
  assert.equal(await decodePostcard(fpCard), null);
  assert.equal(await matchCodeRetired(fpCard), true);
  assert.equal(await encodePostcard({ saved: saveOf(older, []), meta, to: 1 }), null, "no First Printing postcard is written");
  const current = saveOf(friendSetup({ seed: 7, fighters: FIGHTERS, rulesVersion: "v", id: "d2", kind: "postcard", edition: "second-printing" }), []);
  const card = await decodePostcardOutcome(await encodePostcard({ saved: current, meta: { ...meta, id: "d2" }, to: 1 }));
  assert.equal(card.meta.id, "d2");
  assert.ok(EngineSession.restore(card.saved));
  const invite = { id: "i1", seed: 3, host: FIGHTERS[0], hostName: "Agent", hostOrders: "auto", rulesVersion: "v" };
  assert.equal(inviteRetired(await decodeInvite(await encodeInvite(invite))), true, "an invite with no printing");
  assert.equal(inviteRetired({ ...invite, edition: "first-printing" }), true);
  assert.equal(inviteRetired({ ...invite, edition: "second-printing" }), false);
});

test("every after-match surface that rebuilds a session comes back empty for a First Printing save instead of crashing", () => {
  for (const [name, setup] of Object.entries(FIRST_PRINTING_SETUPS)) {
    const saved = saveOf(setup);
    assert.equal(buildReel(saved), null, `${name}: Instant Replay reel and K.O. Comic`);
    assert.equal(incidentReport(saved), null, `${name}: Incident Report`);
    assert.deepEqual(senseiReview(saved), { notes: [], praise: null }, `${name}: Sensei's Review`);
    assert.equal(finishUnattended({ ...saved, unattended: true }, () => null), null, `${name}: a bout left to Auto is not finished`);
  }
  assert.ok(buildReel(spSaved), "a Second Printing match still has its reel");
  assert.ok(incidentReport(spSaved));
});

test("the places that hold an entry can take a retired one out", async () => {
  const records = new Map();
  setSaveBackend("local", () => ({ getItem: (key) => records.get(key) ?? null, setItem: (key, value) => records.set(key, String(value)), removeItem: (key) => records.delete(key), key: (index) => [...records.keys()][index] ?? null, get length() { return records.size; } }));
  const { archiveMatch, archivedMatches, removeArchivedMatch } = await import("../../app/replay/replay-archive.ts");
  const { fileDuel, duelEntries, removeDuel } = await import("../../app/play/friend-store.ts");
  const { keepHighlight, readBinder, removeHighlight } = await import("../../app/story/story-binder.ts");
  const fpCode = await encodeBlob(REPLAY_PREFIX, { s: FIRST_PRINTING_SETUPS.stamped, i: "" });
  const entry = { id: "m1", at: "2026-12-01T00:00:00.000Z", mode: "quick-duel", fighters: FIGHTERS, human: 0, winner: 0, rounds: 4, code: fpCode, event: "saga" };
  archiveMatch(entry);
  archiveMatch({ ...entry, id: "m2", code: await encodeReplay(spSaved) });
  removeArchivedMatch("m1");
  assert.deepEqual(archivedMatches().map((match) => match.id), ["m2"], "the Incident Archive keeps the rest");
  keepHighlight(entry, "old");
  assert.equal(readBinder().length, 1);
  assert.deepEqual(removeHighlight("m1"), [], "the Highlight Binder's Take out");
  fileDuel({ id: "d1", names: ["A", "B"], fighters: FIGHTERS, mySeat: 0, code: fpCode, status: "your-move", winner: null, updatedAt: "2026-12-01" });
  removeDuel("d1");
  assert.deepEqual(duelEntries(), [], "the postcard list's Remove");
});

// Cut-over M12 step 4a: the mat's card Dossier shows a Second Printing card's own effect program (the one its engine
// runs, and the one the Card Library shows), never the First Printing registry record of the same catalog ID.
test("the mat's Dossier shows each Market card's own Second Printing program, never a First Printing registry record", async () => {
  const { programEntry, sessionProgramEntry } = await import("../../app/cards/program-entry.ts");
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const library = read("../../content/editions/second-printing/effects.json").programs;
  const registry = read("../../app/data/card-effects.json").cards;
  let checked = 0;
  for (const seed of [41, 42, 43]) {
    const session = new EngineSession({ ...setupIn("second-printing"), seed });
    assert.equal(session.setup.edition, "second-printing");
    assert.ok(session.game.market.length > 0, `seed ${seed}: a Market is dealt`);
    for (const card of session.game.market) {
      const entry = sessionProgramEntry(session.game, card);
      assert.ok(entry, `${card.catalogId} has a program`);
      assert.deepEqual(entry, programEntry(card.name, library[card.catalogId]), `${card.catalogId}: the Card Library's breakdown`);
      assert.ok(entry.effects.length > 0, `${card.catalogId}: a non-empty breakdown`);
      // The structured-effect registry holds only the base cards (fighters and canonical starters) since the First
      // Printing's records were retired: no Market card can fall back to one.
      assert.equal(registry[card.catalogId], undefined, `${card.catalogId}: no First Printing record`);
      checked += 1;
    }
  }
  assert.ok(checked >= 15, `${checked} Market cards checked`);
  // A fighter has no program and keeps the Dossier's own text.
  const session = new EngineSession(setupIn("second-printing"));
  assert.equal(sessionProgramEntry(session.game, { catalogId: FIGHTERS[0], name: "fighter" }), undefined);
  // The mat hands the Dossier this entry, with the Library's source and revision lines.
  const mat = readFileSync(new URL("../../app/mat/match-table.tsx", import.meta.url), "utf8");
  assert.match(mat, /sessionProgramEntry\(game as unknown as ProgramSource, inspected\)/);
  assert.match(mat, /\{ effectEntry: inspectedEntry, effectRevision: PROGRAM_REVISION, effectSource: PROGRAM_SOURCE \}/);
  assert.match(mat, /\{\.\.\.inspectedProgram\} saved=\{false\} positionLabel="Quick Duel card"/);
});

test("the retired-code check loads the code readers only when a list has codes, so the Story Arc Ledger never downloads the rules runtime to render", () => {
  const source = readFileSync(new URL("../../app/collection/use-retired-codes.ts", import.meta.url), "utf8");
  const staticImports = [...source.matchAll(/^import\s[^;]*?from\s+"([^"]+)"/gm)].map((match) => match[1]);
  assert.deepEqual(staticImports, ["react"], "replay-code and friend-duel (which bring the engine session) are imported on demand");
  assert.match(source, /import\("\.\.\/replay\/replay-code\.ts"\)/);
  assert.match(source, /import\("\.\.\/play\/friend-duel\.ts"\)/);
});
