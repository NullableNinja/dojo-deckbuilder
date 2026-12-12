// Instant Replay: a finished match survives the trip through a replay code move for move, and the Incident
// Report reads a sensible story from it.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { decisionIndices, decodeReplay, encodeReplay, REPLAY_PREFIX } from "../../app/replay/replay-code.ts";
import { incidentReport, turningPoint } from "../../app/replay/incident-report.ts";

EngineSession.cardPoolSource = () => null;

function playOut(seed, table = { cardPool: null }) {
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], humanSeats: [0], rulesVersion: "test", table, difficulty: "certified" });
  for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
    session.game.advanceAutomaticEvents();
    if (session.humanToAct()) {
      if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
      else session.act(session.game.defaultAction(session.legalFor(0)));
    } else session.stepBots(200);
  }
  return session;
}

test("a finished match round-trips through a replay code to the same result", async () => {
  const session = playOut(77);
  assert.ok(session.over);
  const saved = session.save();
  const code = await encodeReplay(saved);
  assert.ok(code.startsWith(`${REPLAY_PREFIX}.`));
  const back = await decodeReplay(code);
  assert.equal(back.decisions.length, saved.decisions.length);
  const replayed = EngineSession.restore(back);
  assert.equal(replayed.game.winner, session.game.winner);
  assert.equal(replayed.game.round, session.game.round);
  assert.deepEqual(replayed.game.players.map((seat) => seat.hp), session.game.players.map((seat) => seat.hp));
  // Indices make the code small: well under a kilobyte per hundred decisions.
  assert.ok(code.length < 400 + saved.decisions.length * 6, `code is ${code.length} characters for ${saved.decisions.length} decisions`);
});

test("a career card pool is carried through the code", async () => {
  const pool = (await import("../../content/editions/second-printing/runtime.json", { with: { type: "json" } })).default.cards.filter((card) => ["Technique", "Item"].includes(card.cardType)).slice(0, 160).map((card) => card.catalogId).sort();
  assert.equal(pool.length, 160);
  // A Second Printing table deals every card that runs, so the pool rides on the save as data: the code still packs it.
  const session = playOut(12);
  const saved = session.save();
  const back = await decodeReplay(await encodeReplay({ ...saved, setup: { ...saved.setup, table: { ...saved.setup.table, cardPool: pool } } }));
  assert.deepEqual(back.setup.table.cardPool, pool);
  assert.equal(back.decisions.length, saved.decisions.length);
});

test("broken codes are refused, not crashed on", async () => {
  assert.equal(await decodeReplay("nonsense"), null);
  assert.equal(await decodeReplay(`${REPLAY_PREFIX}.z.AAAA`), null);
  assert.equal(decisionIndices({ format: 1, setup: { mode: "quick-duel", seed: 3, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], humanSeats: [0], rulesVersion: "t", table: { cardPool: null } }, decisions: [{ kind: "choice", optionId: "nope" }] }), null);
});

test("the Incident Report samples every round and names the biggest hit", () => {
  const session = playOut(31);
  const report = incidentReport(session.save());
  assert.equal(report.timeline[0].round, 0);
  assert.equal(report.timeline.at(-1).round, session.game.round);
  assert.deepEqual(report.timeline.at(-1).hp, session.game.players.map((seat) => Math.max(0, seat.hp)));
  assert.equal(report.winner, session.game.winner);
  const hits = session.game.events.filter((event) => event.type === "attack").map((event) => Number(event.damage) || 0);
  assert.equal(report.biggestHit?.damage ?? 0, Math.max(0, ...hits));
});

test("the Incident Report's breakdowns add up to the damage dealt", () => {
  const session = playOut(31);
  const report = incidentReport(session.save());
  for (const seat of [0, 1]) {
    const dealt = report.totals[seat].dealt;
    assert.equal(report.damageByRound.reduce((sum, round) => sum + round.dealt[seat], 0), dealt, `seat ${seat}: rounds add up`);
    assert.equal(report.zones.reduce((sum, zone) => sum + zone.hits[seat], 0) <= report.totals[seat].hits, true, "zone hits never exceed hits");
  }
  assert.equal(report.damageByRound.length, session.game.round, "one bar per round, quiet rounds included");
  assert.equal(report.cardDamage.reduce((sum, entry) => sum + entry.damage, 0), report.totals[0].dealt, "your cards add up to your damage");
  assert.deepEqual(report.cardDamage[0], report.mvp ?? undefined);
});

test("the turning point is when the winner took the lead for good", () => {
  const timeline = [{ round: 0, hp: [25, 25] }, { round: 1, hp: [20, 25] }, { round: 2, hp: [14, 22] }, { round: 3, hp: [12, 10] }, { round: 4, hp: [9, 0] }];
  assert.deepEqual(turningPoint(timeline, 0, 0), { round: 3, kind: "comeback" });
  const lead = [{ round: 0, hp: [25, 25] }, { round: 1, hp: [25, 21] }, { round: 2, hp: [24, 12] }, { round: 3, hp: [20, 0] }];
  assert.deepEqual(turningPoint(lead, 0, 0), { round: 2, kind: "wire-to-wire" }, "the first round with the biggest swing");
});

test("a Weapon bonus under a Location can be read without a combat opponent (the loadout panel)", () => {
  const session = new EngineSession({ mode: "quick-duel", seed: 9, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], humanSeats: [0], rulesVersion: "test", table: { cardPool: null } });
  const { game } = session;
  const cards = game.marketDeck.concat(game.market);
  const staff = cards.find((card) => card.catalogId === "DDB-WPN-CORE-002") ?? { ...game.players[0].hand[0], catalogId: "DDB-WPN-CORE-002", subtype: "Weapon", tags: ["Staff"], stats: { "Attack Bonus": 1 } };
  game.players[0].equipment.push(staff);
  game.currentLocation = game.locationDeck?.find?.((card) => card.catalogId === "DDB-LOC-CORE-029") ?? game.currentLocation;
  assert.doesNotThrow(() => game.weaponAttackBonus(game.players[0], {}));
});

test("a replay code whose decisions hold an unclosed ~ escape is refused at once, without filling memory", async () => {
  const code = (indices) => `${REPLAY_PREFIX}.j.${Buffer.from(JSON.stringify({ s: { x: 1 }, i: indices })).toString("base64url")}`;
  for (const indices of ["~", "01~zz", "~~", "~!~"]) {
    const started = performance.now();
    assert.equal(await decodeReplay(code(indices)), null, indices);
    assert.ok(performance.now() - started < 1000, `"${indices}" is refused quickly`);
  }
});
