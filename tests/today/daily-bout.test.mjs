// The Daily Bout: the same bout for everyone on a UTC day, a fair round strip, one official result per day, streaks.
import test from "node:test";
import assert from "node:assert/strict";
import { dailyNumber, daySeed, DAILY_EPOCH_DAY, streakHeading, streakWords, roundStrip, streaks, withResult, emptyRecord, shareText, parseRecord } from "../../app/today/daily-bout.ts";
import { matchReceipt } from "../../app/career/career-match.ts";

test("day numbers start at Daily Bout #1 and each day has its own engine seed", () => {
  assert.equal(dailyNumber(DAILY_EPOCH_DAY), 1);
  for (let day = DAILY_EPOCH_DAY; day < DAILY_EPOCH_DAY + 400; day += 1) {
    assert.ok(daySeed(day) > 0 && daySeed(day) < 2 ** 31);
    assert.notEqual(daySeed(day), daySeed(day + 1));
  }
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
  assert.match(text, /Dojo Deckbuilder Daily #5/);
  assert.match(text, /WON in 6 rounds/);
  assert.match(text, /🟥🟦⬜⭐/);
  assert.deepEqual(parseRecord({ version: 2 }), emptyRecord());
});

test("a Daily Bout pays like a career table even with the full catalog", () => {
  const session = { setup: { mode: "quick-duel", seed: 5, fighters: ["A", "B"], humanSeats: [0], table: { cardPool: null }, event: { kind: "daily", day: 1 } }, game: { winner: 0, round: 4, events: [], players: [{ id: 0 }, { id: 1 }] } };
  assert.equal(matchReceipt(session).table, "vs-bots");
  assert.equal(matchReceipt({ ...session, setup: { ...session.setup, event: undefined } }).table, "open-dojo");
});

test("a streak is never \"0-day\": a new player is invited to start one, a running streak is named and kept alive", () => {
  const fresh = streaks(emptyRecord(), DAILY_EPOCH_DAY);
  assert.equal(streakHeading(fresh), "Start your streak today");
  assert.deepEqual(streakWords(fresh, false), { stake: "Day 1 of a streak · the official result counts", chip: null });
  const day = DAILY_EPOCH_DAY + 10;
  let record = emptyRecord();
  for (const past of [day - 3, day - 2, day - 1]) record = withResult(record, { day: past, won: true, rounds: 4, hpLeft: 5, opponentHpLeft: 0, strip: [], biggestHit: 3, fighterId: "A", opponentId: "B" }).record;
  const running = streaks(record, day);
  assert.equal(streakHeading(running), "3-day streak");
  assert.deepEqual(streakWords(running, false), { stake: "Day 4 of your streak · the official result counts", chip: "Day 3 streak, keep it alive" });
  assert.equal(streakWords(running, true).stake, null, "no stake line once today is filed");
  for (const words of [streakHeading(fresh), ...Object.values(streakWords(fresh, false))]) assert.doesNotMatch(String(words), /\b0-day/);
});
