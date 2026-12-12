// The Spare Uniform retry (owner decision, Dec 12): a knockout with a Spare Uniform packed puts the player back in at
// half HP and the opponent keeps the damage dealt before the knockout, in the Corporate Ladder (Story
// Mode v2's boss retry is tested with its engine in tests/story/story-engine.test.mjs). The retry bout starts the opponent on
// the HP they had at the knockout, through the engine's seat positions; replays stay deterministic.
import test from "node:test";
import assert from "node:assert/strict";
import { knockoutHp, opponentHpWords, opponentSeat } from "../../app/career/spare-uniform.ts";
import { boutSetup, newRun, recordBout, STOPS } from "../../app/ladder/ladder-run.ts";
import { chainStep, startChain } from "../../app/mat/auto-continue.ts";
import { defaultOrders } from "../../app/ladder/ladder-orders.ts";
import { autoBattle } from "../../app/ladder/ladder-bout.ts";
import { fileLadderBout } from "../../app/result/match-kind-filers.ts";
import { FIELD_TEST_KEY } from "../../app/ladder/ladder-status.ts";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-12T08:00:00Z";
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const names = (id) => id;

test("the opponent's seat: full HP on a first try; on a retry the HP at the knockout, at least 1 and never above full", () => {
  assert.deepEqual(opponentSeat(20), { maxHp: 20, hp: 20 });
  assert.deepEqual(opponentSeat(20, null), { maxHp: 20, hp: 20 });
  assert.deepEqual(opponentSeat(20, 7), { maxHp: 20, hp: 7 });
  assert.deepEqual(opponentSeat(20, 0), { maxHp: 20, hp: 1 }, "a double knockout brings them back at 1");
  assert.deepEqual(opponentSeat(20, 33), { maxHp: 20, hp: 20 });
  assert.equal(knockoutHp([{ hp: 0 }, { hp: 6 }], 0), 6, "a duel: the other seat");
  assert.equal(knockoutHp([{ hp: 6 }, { hp: 0 }], 1), 6);
  assert.equal(knockoutHp([{ hp: 0 }, { hp: 12, isBoss: true }], 0), 12, "a Boss Blitz: the Boss's seat");
  assert.equal(opponentHpWords({ hp: 20, maxHp: 20 }), "20 HP");
  assert.equal(opponentHpWords({ hp: 6, maxHp: 14 }), "6 / 14 HP, still hurt from your last try");
});

// ---------- The Corporate Ladder ----------

const atBout = (extra = {}) => ({ ...newRun(FIGHTER, 404, AT), stop: STOPS.findIndex((stop) => stop.kind === "bout"), ...extra });

test("Ladder: the retry bout's opponent HP equals their HP at the knockout; the player is back at half HP", () => {
  const run = atBout({ spares: 1 });
  const first = boutSetup(run);
  const full = first.position.seats[1].maxHp;
  assert.equal(first.position.seats[1].hp, full, "the first try is against a fresh opponent");
  const retry = recordBout(run, { stop: run.stop, won: false, hpAfter: 0, opponentHpAfter: 6, opponentId: first.opponentId, auto: false, attempt: 0 });
  assert.equal(retry.stop, run.stop, "the same stop");
  assert.equal(retry.spares, 0);
  assert.equal(retry.hp, Math.ceil(run.maxHp / 2));
  const setup = boutSetup(retry);
  assert.deepEqual(setup.position.seats[1], { maxHp: full, hp: 6 }, "they keep the damage");
  assert.equal(setup.position.seats[0].hp, retry.hp);
  assert.equal(setup.event.id, `${run.id}:${run.stop}:1`, "the second attempt");
  assert.notEqual(setup.seed, first.seed, "the seed policy is unchanged: each attempt deals its own seed");
  // A run filed before the rule (no opponentHpAfter on the bout) retries against a fresh opponent.
  const older = recordBout(run, { stop: run.stop, won: false, hpAfter: 0, opponentId: first.opponentId, auto: false, attempt: 0 });
  assert.equal(boutSetup(older).position.seats[1].hp, full);
});

test("Ladder: the real engine starts the retry with the opponent hurt, and the bout replays the same", () => {
  let run = atBout({ spares: 1 });
  const first = autoBattle(run, { table: TABLE, names });
  // Whatever the first try's result, file it as a knockout with the opponent left where the engine left them.
  const left = Math.max(1, Math.min(first.setup.position.seats[1].maxHp - 3, first.opponentHpAfter || 5));
  run = recordBout(run, { stop: run.stop, won: false, hpAfter: 0, opponentHpAfter: left, opponentId: first.setup.opponentId, auto: true });
  const retry = autoBattle(run, { table: TABLE, names });
  assert.deepEqual(retry.reel.start, [Math.ceil(run.maxHp / 2), left], "the reel opens on half HP against the hurt opponent");
  assert.equal(retry.reel.maxHp[1], first.setup.position.seats[1].maxHp);
  const again = autoBattle(run, { table: TABLE, names });
  assert.deepEqual([again.won, again.hpAfter, again.opponentHpAfter, again.rounds], [retry.won, retry.hpAfter, retry.opponentHpAfter, retry.rounds], "deterministic");
  const restored = EngineSession.restore(retry.session.save());
  assert.ok(restored);
  assert.deepEqual(restored.game.players.map((seat) => seat.hp), retry.session.game.players.map((seat) => seat.hp), "the saved bout replays to the same table");
});

test("Ladder auto-continue: the spare stop still fires, and the retry it hands back keeps the opponent's damage", () => {
  const run = startChain(atBout({ spares: 1 }), defaultOrders());
  const deps = { timesheetFull: () => false, fight: (bout) => ({ won: false, hpAfter: 0, opponentHpAfter: 4, opponentId: boutSetup(bout).opponentId, text: "lost", merit: null, unpaid: false }) };
  const result = chainStep(run, { handFloor: 99, unpaid: false, ack: null }, deps);
  assert.equal(result.stop, "spare-used");
  assert.equal(boutSetup(result.run).position.seats[1].hp, 4);
});

test("Ladder on the mat: the filer reads the opponent's HP from the finished match and files it on the run", () => {
  const store = new Map();
  setSaveBackend("local", () => ({ getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key), key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } }));
  try {
    const run = atBout({ spares: 1 });
    saveStorage.setItem(FIELD_TEST_KEY, JSON.stringify({ run, best: { floors: 0, wins: 0, runsWon: 0, byFighter: {} } }));
    const { event, opponentId } = boutSetup(run);
    assert.equal(fileLadderBout({ id: event.id, won: false, hpAfter: 0, opponentHpAfter: 8, opponentId, fighterId: FIGHTER, stagesCleared: 0 }), "spare");
    const saved = JSON.parse(saveStorage.getItem(FIELD_TEST_KEY)).run;
    assert.equal(saved.bouts.at(-1).opponentHpAfter, 8);
    assert.equal(boutSetup(saved).position.seats[1].hp, 8);
  } finally { resetSaveBackends(); }
});
