// The Daily Bout: the same bout for everyone on a UTC day, a fair round strip, one official result per day, streaks.
import test from "node:test";
import assert from "node:assert/strict";
import { boutPair, dailyBout, dailyNumber, daySeed, DAILY_EPOCH_DAY, roundStrip, streaks, withResult, emptyRecord, shareText, parseRecord } from "../../app/today/daily-bout.ts";
import { matchReceipt } from "../../app/career/career-match.ts";

const ids = Array.from({ length: 30 }, (_, index) => `F${index}`);

test("a day always gives the same two different fighters and the same seed", () => {
  for (let day = DAILY_EPOCH_DAY; day < DAILY_EPOCH_DAY + 400; day += 1) {
    const a = dailyBout(day, ids); const b = dailyBout(day, ids);
    assert.deepEqual(a, b);
    assert.notEqual(a.fighterId, a.opponentId);
    assert.ok(a.seed > 0 && a.seed < 2 ** 31);
  }
  assert.equal(dailyNumber(DAILY_EPOCH_DAY), 1);
  assert.notEqual(daySeed(DAILY_EPOCH_DAY), daySeed(DAILY_EPOCH_DAY + 1));
});

test("Home's pairing and the Daily Bout's pairing are the same function", () => {
  const day = DAILY_EPOCH_DAY + 17;
  const [left, right] = boutPair(day, ids.length);
  assert.deepEqual([ids[left], ids[right]], [dailyBout(day, ids).fighterId, dailyBout(day, ids).opponentId]);
});

test("the strip marks who out-hit whom each round and ends on the knockout", () => {
  const events = [
    { type: "attack", round: 1, attacker: 0, defender: 1, damage: 4 },
    { type: "attack", round: 1, attacker: 1, defender: 0, damage: 2 },
    { type: "attack", round: 2, attacker: 1, defender: 0, damage: 5 },
    { type: "attack", round: 3, attacker: 0, defender: 1, damage: 0 },
    { type: "attack", round: 4, attacker: 0, defender: 1, damage: 9 },
  ];
  assert.deepEqual(roundStrip(events, 0, 4, true), ["hit", "hurt", "even", "ko"]);
  assert.deepEqual(roundStrip(events, 0, 4, false).at(-1), "down");
});

test("the first finished bout of a day is official; replays are practice", () => {
  const result = { day: 100, won: true, rounds: 5, hpLeft: 7, opponentHpLeft: 0, strip: ["hit", "ko"], biggestHit: 6, fighterId: "A", opponentId: "B" };
  const first = withResult(emptyRecord(), result);
  assert.equal(first.official, true);
  const again = withResult(first.record, { ...result, won: false });
  assert.equal(again.official, false);
  assert.equal(again.record.results[100].won, true);
});

test("streaks count back from today, or from yesterday while today is open", () => {
  let record = emptyRecord();
  for (const [day, won] of [[10, true], [11, true], [12, false], [13, true]]) record = withResult(record, { day, won, rounds: 3, hpLeft: 1, opponentHpLeft: 0, strip: [], biggestHit: 1, fighterId: "A", opponentId: "B" }).record;
  assert.deepEqual(streaks(record, 13), { played: 4, wins: 1, total: 4, totalWins: 3 });
  assert.equal(streaks(record, 14).played, 4, "today still open keeps yesterday's streak");
  assert.equal(streaks(record, 15).played, 0, "a missed day breaks it");
});

test("the share text carries the bout number, the result and the strip", () => {
  const text = shareText({ day: DAILY_EPOCH_DAY + 4, won: true, rounds: 6, hpLeft: 9, opponentHpLeft: 0, strip: ["hit", "hurt", "even", "ko"], biggestHit: 7, fighterId: "A", opponentId: "B" }, { fighter: "Auntie Parry", opponent: "Coach Karen" }, "https://example.test/#daily");
  assert.match(text, /Paper-Fu Daily #5/);
  assert.match(text, /WON in 6 rounds/);
  assert.match(text, /🟥🟦⬜⭐/);
  assert.deepEqual(parseRecord({ version: 2 }), emptyRecord());
});

test("a Daily Bout pays like a career table even with the full catalog", () => {
  const session = { setup: { mode: "quick-duel", seed: 5, fighters: ["A", "B"], humanSeats: [0], table: { cardPool: null }, event: { kind: "daily", day: 1 } }, game: { winner: 0, round: 4, events: [], players: [{ id: 0 }, { id: 1 }] } };
  assert.equal(matchReceipt(session).table, "vs-bots");
  assert.equal(matchReceipt({ ...session, setup: { ...session.setup, event: undefined } }).table, "open-dojo");
});
