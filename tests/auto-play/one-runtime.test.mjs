// The one auto-play runtime (engine/bout/, docs/auto-play.md): the policy table, seat controllers from decision 0, the
// recorder, take over / hand back, the one ledger shape and the headless runner. The determinism contract
// (docs/cleanup/autoplay.md §5): (a) a seat on a controller from decision 0 plays as the old wrapper did; (b) taking
// over at decision k and playing what Auto would have played gives the same match; (c) save and restore at any
// decision, with coaching switches, gives the same game; (d) take over then hand straight back equals watching.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { policyFor, seatedPolicy, styleSpec } from "../../engine/bout/policy.mjs";
import { cutAt, controlSummary, handBack } from "../../engine/bout/control.mjs";
import { cutForEvent, hpSnapshots, recordTape } from "../../engine/bout/tape.mjs";
import { assertPlayOutMatchesRun } from "../helpers/play-out-vs-run.mjs";
import { autoController, computerController, turnSplit } from "../../engine/seat-control.mjs";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { stableHash } from "../equivalence/harness.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"];
const seeds = (count, from = 1) => Array.from({ length: count }, (_, index) => from + index * 7);
const setupFor = (seed, extra = {}) => ({ mode: "quick-duel", seed, fighters: FIGHTERS, humanSeats: [], rulesVersion: "auto-play-test", table: TABLE, difficulty: "student", career: false, ...extra });
const digest = (session) => ({ winner: session.game.winner, round: session.game.round, hp: session.game.players.map((player) => player.hp), events: session.game.events.length, decisions: stableHash(session.decisions) });
const SPECS = [{ level: "student" }, { level: "certified", habits: { market: "power" } }];
const computers = () => SPECS.map((spec) => computerController(spec));

test("policyFor builds each judgement once, whatever order its habits are written in", () => {
  assert.equal(policyFor("student"), policyFor({ level: "student" }));
  assert.equal(policyFor({ level: "certified", habits: { market: "power", defendFrom: 2 } }), policyFor({ habits: { defendFrom: 2, market: "power" }, level: "certified" }));
  assert.notEqual(policyFor({ level: "certified" }), policyFor({ level: "certified", peeksAtHand: false }));
  assert.throws(() => policyFor({ habits: {} }), /Not a policy spec/);
  const spec = styleSpec(AUTO_STYLES, AUTO_STYLES.default);
  assert.equal(spec.level, AUTO_STYLES.base);
  assert.equal(spec.peeksAtHand, AUTO_STYLES.peeksAtHand);
});

test("(a) a seat on a controller from decision 0 plays exactly as the old seat-policy wrapper, on 20 seeds", () => {
  for (const seed of seeds(20)) {
    const wrapped = new EngineSession(setupFor(seed), seatedPolicy((seat) => policyFor(SPECS[seat === 0 ? 0 : 1])));
    wrapped.runToEnd();
    const seated = new EngineSession(setupFor(seed, { controllers: computers() }));
    seated.runToEnd();
    assert.deepEqual(digest(seated), digest(wrapped), `seed ${seed}`);
  }
});

test("playOut makes the same decisions as Game.run for the same judgement (a 20-seed sample; 200 in the slow tier)", () => {
  for (let seed = 1; seed <= 20; seed += 1) assertPlayOutMatchesRun(seed);
});

/** A finished bout with seat 0 owned and on an Auto style from the start (the mat's Auto, the pop-up). */
function autoBout(seed) {
  const session = new EngineSession(setupFor(seed, { humanSeats: [0], controllers: [autoController(AUTO_STYLES.default), null] }));
  const tape = recordTape(session);
  session.runToEnd();
  return { session, tape };
}

/** Play `session` on, with seat 0 decided by hand exactly as `policy` would decide. */
function playByHandAs(session, policy) {
  for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
    if (!session.personToAct()) { if (!session.stepBots(200).length && !session.personToAct() && !session.over && session.waitingOn() === null) break; continue; }
    const { game } = session;
    if (game.pendingChoice) session.choose(policy.chooseChoice(game, game.pendingChoice).optionId);
    else session.act(policy.chooseAction(game, session.legalFor(0)));
  }
}

test("(b) taking over at decision k and playing what Auto would play gives the same match (5 seeds x 3 cuts)", () => {
  const auto = policyFor(styleSpec(AUTO_STYLES, AUTO_STYLES.default));
  for (const seed of seeds(5)) {
    const { session: watched } = autoBout(seed);
    const saved = watched.save();
    for (const share of [0.25, 0.5, 0.75]) {
      const cut = Math.floor(saved.decisions.length * share);
      const taken = EngineSession.restore(cutAt(saved, cut, 0));
      assert.ok(taken, `seed ${seed} cut ${cut} restores`);
      assert.ok(taken.personToAct() || taken.waitingOn() !== 0 || taken.over);
      playByHandAs(taken, auto);
      assert.deepEqual(digest(taken), digest(watched), `seed ${seed} cut ${cut}`);
      // The ledger names who played: Auto before the cut, the person after it.
      const split = controlSummary(taken, 0);
      assert.ok(split.autoTurns < split.turns || cut === saved.decisions.length, `seed ${seed} cut ${cut}: some turns played by hand`);
    }
  }
});

test("(c) save and restore at any decision, coaching switches included, gives the identical game", () => {
  for (const seed of seeds(5)) {
    const session = new EngineSession(setupFor(seed, { controllers: computers() }));
    let switched = 0;
    for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
      session.stepBots(40);
      if (session.decisions.length > (switched + 1) * 12) { switched += 1; session.steer(0, computerController(SPECS[switched % 2])); }
      const saved = JSON.parse(JSON.stringify(session.save()));
      assert.equal(saved.format, 2, "setup controllers write format 2");
      const again = EngineSession.restore(saved);
      assert.ok(again, `seed ${seed} at ${saved.decisions.length}`);
      assert.deepEqual(digest(again), digest(session));
      assert.deepEqual(again.control, session.control);
      assert.deepEqual(again.marks, session.marks);
    }
    assert.ok(switched > 0, `seed ${seed}: a coaching call was made`);
  }
});

test("(d) take over then hand straight back ends exactly as watching to the end (5 seeds x 3 cuts)", () => {
  for (const seed of seeds(5)) {
    const watched = new EngineSession(setupFor(seed, { humanSeats: [0], controllers: computers() }));
    watched.runToEnd();
    const saved = watched.save();
    for (const share of [0.25, 0.5, 0.75]) {
      const cut = Math.floor(saved.decisions.length * share);
      const taken = EngineSession.restore(cutAt(saved, cut, 0));
      assert.deepEqual(handBack(taken, 0), computers()[0], "hand back returns the seat to the judgement it was watched with");
      taken.runToEnd();
      assert.deepEqual(digest(taken), digest(watched), `seed ${seed} cut ${cut}`);
    }
  }
});

test("the recorder's take-over cut is a lookup that matches replaying prefixes", () => {
  for (const seed of seeds(3)) {
    const { session, tape } = autoBout(seed);
    const saved = session.save();
    const reached = (count, eventIndex) => {
      const probe = EngineSession.restore({ ...saved, decisions: saved.decisions.slice(0, count), control: undefined, watched: undefined });
      return probe.game.events.length > eventIndex || probe.game.winner !== null;
    };
    for (const eventIndex of [-1, 5, Math.floor(session.game.events.length / 2), session.game.events.length + 3]) {
      let low = 0;
      let high = saved.decisions.length;
      while (low < high) { const mid = Math.floor((low + high) / 2); if (reached(mid, eventIndex)) high = mid; else low = mid + 1; }
      assert.equal(cutForEvent(tape, eventIndex), low, `seed ${seed} event ${eventIndex}`);
    }
    assert.equal(hpSnapshots(tape).length, saved.decisions.length);
    assert.deepEqual(hpSnapshots(tape).at(-1).hp, session.game.players.map((player) => player.hp));
  }
});

test("controlSummary is the mat's turn split, and counts a computer playing an owned seat as Auto", () => {
  for (const seed of seeds(4)) {
    const { session } = autoBout(seed);
    assert.deepEqual(controlSummary(session, 0), turnSplit(session.marks, 0));
    const watched = new EngineSession(setupFor(seed, { humanSeats: [0], controllers: computers() }));
    watched.runToEnd();
    const split = controlSummary(watched, 0, { speed: 2, skippedShare: 0.25 });
    assert.equal(split.autoTurns, split.turns, "every turn was the computer's");
    assert.equal(split.unwatchedTurns ?? 0, Math.round(split.turns * 0.25));
    assert.deepEqual(split.watchedSpeeds, { 2: split.turns - (split.unwatchedTurns ?? 0) });
  }
});

test("format-1 saves still restore and save as the same record; format 2 is written only when a save needs it", () => {
  for (const seed of seeds(4)) {
    const session = new EngineSession(setupFor(seed, { humanSeats: [0] }));
    session.watchSpeed = () => 2;
    session.setController(0, autoController(AUTO_STYLES.default));
    session.stepBots(60);
    session.setController(0, { kind: "person" });
    for (let guard = 0; guard < 30 && session.personToAct(); guard += 1) {
      const { game } = session;
      if (game.pendingChoice) session.choose(game.defaultChoice().optionId); else session.act(game.defaultAction(session.legalFor(0)));
      session.stepBots(10);
    }
    session.setController(0, autoController(AUTO_STYLES.default));
    session.runToEnd();
    const saved = JSON.parse(JSON.stringify(session.save()));
    assert.equal(saved.format, 1, "a mat save with only person/Auto hand-offs stays format 1");
    for (const flags of [{}, { reel: true }, { unattended: true }]) {
      const again = EngineSession.restore({ ...saved, ...flags });
      assert.ok(again, `seed ${seed} ${JSON.stringify(flags)}`);
      // The same record (restore has always put the table's card pool first, so keys are compared, not their order).
      assert.deepEqual(JSON.parse(JSON.stringify(again.save())), saved);
    }
  }
});

test("take over on the opening of a bout put on Auto at decision 0 still hands back to that Auto style", () => {
  const session = new EngineSession(setupFor(12, { humanSeats: [0] }));
  session.setController(0, autoController(AUTO_STYLES.default));
  session.runToEnd();
  const saved = session.save();
  assert.equal(saved.format, 1);
  const taken = EngineSession.restore(cutAt(saved, 0, 0));
  assert.ok(taken, "the cut at the opening restores");
  assert.deepEqual(taken.controllerOf(0), { kind: "person" });
  assert.deepEqual(handBack(taken, 0), autoController(AUTO_STYLES.default), "the interrupted Auto style comes back");
  taken.runToEnd();
  assert.deepEqual(digest(taken), digest(session));
});

test("owning a seat nobody owned keeps the computer's earlier decisions the computer's", () => {
  const session = new EngineSession(setupFor(19));
  session.runToEnd();
  const saved = session.save();
  const cut = Math.floor(saved.decisions.length / 2);
  const taken = EngineSession.restore(cutAt(saved, cut, 0));
  assert.ok(taken);
  const mine = taken.marks.map((mark, index) => [mark, index]).filter(([mark]) => mark.seat === 0);
  assert.ok(mine.length > 0);
  // Every decision before the cut was the computer's, so the ledger files those turns as not played by hand.
  const split = controlSummary(taken, 0);
  assert.equal(split.autoTurns, split.turns, "nothing before the cut is counted as hand-played");
  assert.deepEqual(handBack(taken, 0), { kind: "computer" }, "hand back returns the seat to the computer");
});
