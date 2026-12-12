// Cut-over milestone 2 (docs/second-printing-cutover-plan.md): the after-match screens name the cards the match's own
// printing dealt. The Second Printing reuses First Printing catalog IDs for different cards, so a lookup that forgets
// the printing names the wrong card: the Instant Replay reel, the Incident Report, Sensei's Review, the K.O. Comic
// (sessionCard) and the Personnel favourites must all read the match's printing. The First Printing is retired (cut-over
// M12): a First Printing save opens nowhere (tests/engine/retired-matches.test.mjs), so only the Second Printing is checked here.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { readFileSync } from "node:fs";

/** The First Printing names of the IDs the Second Printing renamed (frozen at the cut-over). */
const OLD_NAMES = new Map(Object.entries(JSON.parse(readFileSync(new URL("../../content/editions/second-printing/reprints.json", import.meta.url), "utf8")).cards).map(([id, { from }]) => [id, from]));
import { buildReel } from "../../app/replay/replay-reel.ts";
import { incidentReport } from "../../app/replay/incident-report.ts";
import { senseiReview } from "../../app/learn/sensei-review.ts";
import { sessionCard } from "../../app/mat/session-card-name.ts";
import { emptyPersonnel, fileMatch } from "../../app/career/personnel.ts";

function finishedMatch(seed, edition) {
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, edition);
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [], rulesVersion: "test", table, difficulty: "certified" });
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  assert.notEqual(session.game.winner, null);
  return session;
}

/** The Attacks seat 0 hit with, by catalog ID, and the name the dealt card prints. */
const hitsBy = (session, seat) => new Map(session.game.events.filter((event) => event.type === "attack" && event.attacker === seat && Number(event.damage) > 0).map((event) => [String(event.card), session.game.data.byId.get(String(event.card))?.name]));
/** A Second Printing match whose seat 0 hit with a card the First Printing names differently under the same ID. */
function secondPrintingMatchWithSharedId() {
  for (let seed = 1; seed < 40; seed += 1) {
    const session = finishedMatch(seed, "second-printing");
    const shared = [...hitsBy(session, 0)].filter(([id, name]) => OLD_NAMES.has(id) && OLD_NAMES.get(id) !== name);
    if (shared.length) return { session, shared: new Map(shared) };
  }
  throw new Error("no seeded Second Printing match hit with a reused catalog ID");
}

const { session: spMatch, shared } = secondPrintingMatchWithSharedId();
const spSaved = spMatch.save();

test("the Instant Replay reel names a Second Printing match's cards from the Second Printing", () => {
  const reel = buildReel(spSaved);
  assert.ok(reel);
  for (const [id, name] of shared) {
    assert.equal(reel.cardName(id), name, `${id} is ${name} in this match, not ${OLD_NAMES.get(id)}`);
  }
});

test("the Incident Report names the biggest hit, the MVP and the damage by card from the match's printing", () => {
  const report = incidentReport(spSaved, 0);
  assert.ok(report);
  for (const entry of report.cardDamage) assert.equal(report.cardNames[entry.card], spMatch.game.data.byId.get(entry.card).name);
  assert.ok(report.cardDamage.some((entry) => shared.has(entry.card)), "a reused ID is in the report");
  assert.equal(report.cardNames[report.mvp.card], spMatch.game.data.byId.get(report.mvp.card).name);
});

test("Sensei's Review frames the hit of the match with the card's name in the match's printing", () => {
  const { praise } = senseiReview(spSaved, 0);
  if (praise?.kind === "praise-hit") {
    const named = [...hitsBy(spMatch, 0).values()].some((name) => praise.text.startsWith(name));
    assert.ok(named, praise.text);
    for (const [id, name] of shared) if (OLD_NAMES.get(id) !== name) assert.ok(!praise.text.startsWith(`${OLD_NAMES.get(id)} `), "never the First Printing name");
  }
});

test("the K.O. Comic's finishing card comes from the match's own printing", () => {
  for (const [id, name] of shared) assert.equal(sessionCard(spMatch.game, id).name, name);
});

test("Personnel favourites file a Second Printing match's plays under their Second Printing key", () => {
  const filed = fileMatch(emptyPersonnel(), { id: "sp", saved: spSaved, events: spMatch.game.events, winner: spMatch.game.winner, rounds: spMatch.game.round, seat: 0, at: "2026-12-11" });
  const keys = Object.keys(filed.fighters["DDB-CHR-CORE-001"].cards);
  assert.ok(keys.length > 0);
  assert.ok(keys.every((key) => key.startsWith("SP:")), keys.join());
});
