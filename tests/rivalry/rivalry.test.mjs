// Department Rivalry (app/home/rivalry.ts, rivalry-store.ts): K.O.s filed through the shared "knockout-filed" rule with its
// daily cap, a seeded rival pace (same season, same pace), a cosmetic stamp for a won season, and a record that travels.
import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTO_WEIGHT, DAILY_CAP, SEASON_DAYS, fileKnockouts, freshRivalry, parseRivalry, pickSide, rivalPosts, rivalSeason, rivalTotal, rivalryFor,
  seasonOfDay, seasonStartDay, wonSeason, yourTotal,
} from "../../app/home/rivalry.ts";
import { RIVALRY_RECORD } from "../../app/home/rivalry-store.ts";
import { exportableRecords, resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";
import { isExported, isSynced, recordSpec } from "../../app/platform/save-manifest.ts";
import { collectBundle } from "../../app/platform/profile-bundle.ts";
import { fileFinishedMatch } from "../../app/result/match-filing.ts";

const SEASON = 3;
const DAY = seasonStartDay(SEASON) + 2;
const knockouts = (count, by = 0) => Array.from({ length: count }, (_, index) => ({ type: "knockout", player: 1, by, round: index + 1 }));
const joined = () => pickSide(freshRivalry(SEASON), rivalSeason(SEASON).sides[0]);

test("same season, same pace: the departments, the rival's curve and its staff are seeded by the season", () => {
  assert.deepEqual(rivalSeason(SEASON), rivalSeason(SEASON));
  assert.notDeepEqual(rivalSeason(SEASON).pace, rivalSeason(SEASON + 1).pace);
  const rival = rivalSeason(SEASON);
  assert.equal(rival.pace.length, SEASON_DAYS);
  assert.notEqual(rival.sides[0], rival.sides[1]);
  assert.ok(rival.pace.every((kos) => kos >= 1 && kos < DAILY_CAP), "the staff never file a full day's cap, so a player at the cap every day wins");
  assert.ok(rivalTotal(rival, 0) < rivalTotal(rival, SEASON_DAYS - 1));
  assert.ok(rivalPosts(rival, 5).every((post) => rival.staff.includes(post.handle)));
});

test("the daily cap holds across matches and comes back the next day", () => {
  let entry = fileKnockouts(joined(), { events: knockouts(4), seat: 0, resultId: "a", day: DAY });
  entry = fileKnockouts(entry, { events: knockouts(4), seat: 0, resultId: "b", day: DAY });
  assert.equal(entry.kos[DAY], DAILY_CAP);
  entry = fileKnockouts(entry, { events: knockouts(3), seat: 0, resultId: "c", day: DAY + 1 });
  assert.equal(yourTotal(entry), DAILY_CAP + 3);
});

test("only your own K.O.s count, each match once, and only after you pick a side in this season", () => {
  assert.equal(yourTotal(fileKnockouts(joined(), { events: knockouts(3, 1), seat: 0, resultId: "a", day: DAY })), 0, "the opponent's K.O.s");
  const once = fileKnockouts(joined(), { events: knockouts(2), seat: 0, resultId: "a", day: DAY });
  assert.equal(fileKnockouts(once, { events: knockouts(2), seat: 0, resultId: "a", day: DAY }), once);
  assert.equal(yourTotal(fileKnockouts(freshRivalry(SEASON), { events: knockouts(2), seat: 0, resultId: "a", day: DAY })), 0, "no side yet");
  assert.equal(yourTotal(fileKnockouts(joined(), { events: knockouts(2), seat: 0, resultId: "a", day: seasonStartDay(SEASON + 1) })), 0, "next season's day");
  assert.equal(pickSide(joined(), rivalSeason(SEASON).sides[1]).side, rivalSeason(SEASON).sides[0], "one side a season");
  assert.equal(pickSide(freshRivalry(SEASON), "Not a department").side, null);
});

test("a won season leaves a cosmetic stamp; a lost or unjoined one does not", () => {
  let won = joined();
  for (let day = 0; day < SEASON_DAYS; day += 1) won = fileKnockouts(won, { events: knockouts(DAILY_CAP), seat: 0, resultId: `r${day}`, day: seasonStartDay(SEASON) + day });
  assert.equal(wonSeason(won), true);
  const next = rivalryFor(won, SEASON + 1);
  assert.deepEqual(next.stamps, [{ season: SEASON, side: won.side, score: DAILY_CAP * SEASON_DAYS, rivalScore: rivalTotal(rivalSeason(SEASON), SEASON_DAYS - 1) }]);
  assert.equal(next.side, null);
  assert.deepEqual(rivalryFor(next, SEASON + 2).stamps, next.stamps, "stamps carry on");
  assert.deepEqual(rivalryFor(joined(), SEASON + 1).stamps, []);
  assert.deepEqual(rivalryFor(freshRivalry(SEASON), SEASON + 1).stamps, []);
  assert.equal(seasonOfDay(seasonStartDay(SEASON) + SEASON_DAYS - 1), SEASON);
  assert.equal(seasonOfDay(seasonStartDay(SEASON) + SEASON_DAYS), SEASON + 1);
});

test("a match Auto played counts its K.O.s at half value (owner, Dec 13; kept by the lead Dec 18), within the same daily cap", () => {
  assert.equal(AUTO_WEIGHT, 0.5, "content/scoring.json knockout-filed autoWeight");
  let entry = fileKnockouts(joined(), { events: knockouts(3), seat: 0, resultId: "auto-1", day: DAY, auto: true });
  assert.equal(yourTotal(entry), 1.5);
  entry = fileKnockouts(entry, { events: knockouts(2), seat: 0, resultId: "hand-1", day: DAY });
  assert.equal(yourTotal(entry), 3.5, "a hand-played match counts in full");
  entry = fileKnockouts(entry, { events: knockouts(5), seat: 0, resultId: "auto-2", day: DAY, auto: true });
  assert.equal(entry.kos[DAY], DAILY_CAP, "Auto K.O.s fill the day's cap at most");
  assert.deepEqual(parseRivalry(JSON.parse(JSON.stringify(entry))), entry, "a half-K.O. day survives the save");
});

test("a record saved with half K.O.s (Auto at half value, Dec 13-17) still parses back to itself", () => {
  const saved = { ...joined(), kos: { [DAY]: 2.5 }, filed: ["auto-1", "hand-1"] };
  assert.deepEqual(parseRivalry(JSON.parse(JSON.stringify(saved))), saved);
  assert.equal(yourTotal(parseRivalry(saved)), 2.5);
});

test("a stored record parses back to itself, and a damaged one is cleaned or refused", () => {
  const entry = fileKnockouts(joined(), { events: knockouts(2), seat: 0, resultId: "a", day: DAY });
  assert.deepEqual(parseRivalry(JSON.parse(JSON.stringify(entry))), entry);
  assert.equal(parseRivalry({ side: "Legal" }), null);
  assert.deepEqual(parseRivalry({ season: 1, side: null, kos: { [DAY]: 99, bad: 2 }, filed: [1, "x"], stamps: [{ season: 0 }] }), { season: 1, side: null, kos: { [DAY]: DAILY_CAP }, filed: ["x"], stamps: [] });
});

function device(entries = {}) {
  const data = new Map(Object.entries(entries));
  const store = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); }, data };
  setSaveBackend("local", () => store);
  return store;
}
test.afterEach(() => resetSaveBackends());

test("the rivalry record is player progress: exported, synced, carried by the save file and the transfer code", () => {
  const NAME = "paper-fu-rivalry-v1";
  assert.equal(RIVALRY_RECORD.key, saveKey(NAME));
  assert.equal(recordSpec(NAME)?.policy, "progress");
  assert.equal(isExported(NAME), true);
  assert.equal(isSynced(NAME), true);
  const entry = { ...fileKnockouts(joined(), { events: knockouts(2), seat: 0, resultId: "a", day: DAY }), stamps: [{ season: 1, side: "Legal" }] };
  const store = device({ [saveKey(NAME)]: JSON.stringify(entry) });
  assert.ok(NAME in exportableRecords(store));
  for (const light of [false, true]) assert.deepEqual(parseRivalry(JSON.parse(collectBundle(store, { light }).keys[NAME])), entry, light ? "transfer code" : "save file");
});

test("the match filing hands a paid match's log to the rivalry once, and a puzzle mat's not at all", () => {
  const calls = [];
  const session = { over: true, setup: { humanSeats: [0], fighters: ["a", "b"], mode: "quick-duel", seed: 1 }, decisions: [], game: { events: knockouts(1), winner: 0, players: [{ hp: 5 }, { hp: 0 }] }, turnSplit: () => ({ autoTurns: 0, turns: 1 }) };
  const deps = { storage: null, recordResult: () => null, recordForge: () => undefined, recordPersonnel: () => {}, fileDaily: () => false, fileRivalry: (match) => calls.push(match) };
  fileFinishedMatch(session, deps);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].seat, 0);
  assert.equal(calls[0].events, session.game.events);
  assert.equal(calls[0].auto, false, "played by hand");
  const onAuto = { ...session, seed: 2, setup: { ...session.setup, seed: 2 }, turnSplit: () => ({ autoTurns: 3, turns: 4 }) };
  fileFinishedMatch(onAuto, deps);
  assert.equal(calls.at(-1).auto, true, "fewer than half the turns by hand: an Auto match");
  calls.pop();
  fileFinishedMatch({ ...session, decisions: [1] }, deps, { pays: false });
  assert.equal(calls.length, 1);
});

// Lane 05 call: a 1v1 Quick Duel won by K.O. logs no "knockout" entry, so its winning K.O. went unfiled.
test("a 1v1 knockout win files its closing K.O. even though the log never wrote one", () => {
  const calls = [];
  const game = { events: [{ type: "attack", attacker: 0, defender: 1, damage: 6, round: 4 }], winner: 0, reason: "knockout", round: 4, players: [{ hp: 5 }, { hp: 0 }] };
  const session = { over: true, setup: { humanSeats: [0], fighters: ["a", "b"], mode: "quick-duel", seed: 1105 }, decisions: [], game, turnSplit: () => ({ autoTurns: 0, turns: 1 }) };
  fileFinishedMatch(session, { storage: null, recordResult: () => null, recordForge: () => undefined, recordPersonnel: () => {}, fileDaily: () => false, fileRivalry: (match) => calls.push(match) });
  assert.equal(yourTotal(fileKnockouts(joined(), { ...calls[0], day: DAY })), 1);
  assert.equal(game.events.length, 1, "the game's own log is untouched");
});
