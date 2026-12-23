// Background play (docs/auto-battle-plan.md §3.7): a bout left to Auto (a hidden tab, another app, another page, a
// closed app) is finished from its save exactly as it would have been on screen, filed exactly once, even if the
// mat, a hidden-tab timer and a reload all try, and its card waits for the player.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { AWAY_GRACE_MS, AwayClock, DUEL_SAVE_KEY, clearFinishedAway, finishSavedDuel, finishUnattended, markUnattended, readFinishedAway } from "../../app/mat/auto-runner.ts";
import { fileFinishedMatch, filedMatch } from "../../app/result/match-filing.ts";
import { resultIdOf } from "../../app/result/result-id.ts";
import { readFinishedBouts } from "../../app/result/finished-bouts.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** Stores that count what they were asked to file. */
function countingDeps(storage) {
  const calls = { result: 0, forge: 0, personnel: 0, daily: [] };
  return {
    calls,
    deps: {
      storage,
      recordResult: () => { calls.result += 1; return { eligible: true, merit: 1 }; },
      recordForge: () => { calls.forge += 1; },
      recordPersonnel: () => { calls.personnel += 1; },
      fileDaily: (result) => { calls.daily.push(result); return calls.daily.length === 1; },
    },
  };
}

/** A match the person starts, then hands to Auto, saved mid-bout. */
function handedToAuto(event, seed = 83) {
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: [fighters[4], fighters[12]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", table: { tempo: true, locations: true }, event });
  for (let guard = 0; guard < 2000 && session.decisions.length < 25; guard += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  session.setController(0, { kind: "auto", style: "tempo" });
  return session;
}

test("a bout left to Auto finishes from its save exactly as it would have on screen", () => {
  const watched = handedToAuto(undefined);
  const saved = JSON.parse(JSON.stringify(markUnattended(watched.save())));
  watched.runToEnd();
  const { calls, deps } = countingDeps(memoryStorage());
  const away = finishUnattended(saved, (session) => fileFinishedMatch(session, deps));
  assert.ok(away);
  assert.deepEqual(away.saved.decisions, watched.decisions, "the same bout, decision for decision");
  assert.equal(away.filed.resultId, resultIdOf(watched));
  assert.equal(calls.result, 1);
});

test("a hidden-tab bout is filed exactly once: the timer, the return and a reload all find it filed", async () => {
  const storage = memoryStorage();
  const session = handedToAuto({ kind: "daily", day: 20431 }, 89);
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(markUnattended(session.save())));
  const { calls, deps } = countingDeps(storage);
  const file = (finished) => fileFinishedMatch(finished, deps);
  // The hidden tab's timer fires and finishes the bout.
  const away = finishSavedDuel(storage, file);
  assert.ok(away?.filed);
  assert.equal(storage.getItem(DUEL_SAVE_KEY), null, "the save is cleared once the bout is filed");
  assert.deepEqual(readFinishedAway(storage).saved.decisions, away.saved.decisions, "the card waits with the finished bout");
  // The page is shown again: nothing left to finish.
  assert.equal(finishSavedDuel(storage, file), null);
  // The mat's own end-of-match filing sees the same result already filed.
  const replayed = EngineSession.restore(away.saved);
  assert.deepEqual(fileFinishedMatch(replayed, deps), away.filed);
  // A reload: a fresh copy of the filing module (nothing in memory) still finds it in storage.
  const reloaded = await import(`../../app/result/match-filing.ts?reload=${Date.now()}`);
  assert.deepEqual(reloaded.fileFinishedMatch(EngineSession.restore(away.saved), deps), away.filed);
  assert.deepEqual(filedMatch(away.filed.resultId, storage), away.filed);
  assert.deepEqual({ result: calls.result, forge: calls.forge, personnel: calls.personnel, daily: calls.daily.length }, { result: 1, forge: 1, personnel: 1, daily: 1 });
  assert.equal(calls.daily[0].assisted, true, "the Daily Bout score is marked Assisted");
  assert.equal(away.filed.daily.official, true);
  clearFinishedAway(storage);
  assert.equal(readFinishedAway(storage), null);
});

test("only a bout left to Auto is finished: a watched Auto bout resumes, a person's seat waits", () => {
  const storage = memoryStorage();
  const watched = handedToAuto(undefined, 97);
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(watched.save()));
  assert.equal(finishSavedDuel(storage), null, "not marked unattended: it resumes on the mat, still on Auto");
  assert.ok(storage.getItem(DUEL_SAVE_KEY));
  const resumed = EngineSession.restore(JSON.parse(storage.getItem(DUEL_SAVE_KEY)));
  assert.deepEqual(resumed.controllerOf(0), { kind: "auto", style: "tempo" });
  watched.setController(0, { kind: "person" });
  assert.equal(finishUnattended(markUnattended(watched.save())), null, "a person would have to act");
});

test("filing an unattended result preserves a match saved during filing", () => {
  const storage = memoryStorage();
  const session = handedToAuto(undefined, 98);
  const parked = JSON.stringify(handedToAuto(undefined, 99).restart().save());
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(markUnattended(session.save())));
  const away = finishSavedDuel(storage, () => {
    storage.setItem(DUEL_SAVE_KEY, parked);
    return null;
  });
  assert.equal(away.saved.setup.seed, session.setup.seed);
  assert.equal(readFinishedAway(storage)?.saved.setup.seed, session.setup.seed);
  assert.equal(storage.getItem(DUEL_SAVE_KEY), parked);
});

test("a Story Mode bout finished away is noted for its board, and its card leads home", () => {
  const storage = memoryStorage();
  const session = handedToAuto({ kind: "story-mode", id: "act-i:encounter-2" }, 101);
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(markUnattended(session.save())));
  const { deps } = countingDeps(storage);
  const away = finishSavedDuel(storage, (finished) => fileFinishedMatch(finished, deps));
  // A bout of the retired Classic boards (Story Mode v1) leads to Story Mode.
  assert.equal(away.returnTo?.hash, "#campaigns/story");
  const noted = readFinishedBouts(storage);
  assert.equal(noted.length, 1);
  assert.deepEqual({ kind: noted[0].kind, id: noted[0].id, human: noted[0].human }, { kind: "story-mode", id: "act-i:encounter-2", human: 0 });
});

test("a match between friends, or one still running, files nothing", () => {
  const { calls, deps } = countingDeps(memoryStorage());
  const running = handedToAuto(undefined, 103);
  assert.equal(fileFinishedMatch(running, deps), null);
  const friends = new EngineSession({ mode: "quick-duel", seed: 5, fighters: [fighters[1], fighters[2]], humanSeats: [0, 1], rulesVersion: "test" });
  for (let guard = 0; guard < 20000 && !friends.over; guard += 1) {
    if (friends.game.pendingChoice) friends.choose(friends.game.defaultChoice().optionId);
    else if (friends.waitingOn() !== null) friends.act(friends.game.defaultAction(friends.legalFor(friends.waitingOn())));
    else friends.stepBots();
  }
  assert.ok(friends.over);
  assert.equal(fileFinishedMatch(friends, deps), null);
  assert.equal(calls.result, 0);
});

test("a glance away carries on; three seconds or more counts as away", () => {
  const clock = new AwayClock();
  clock.hidden(1000);
  assert.equal(clock.due(1000 + AWAY_GRACE_MS - 1), false);
  assert.equal(clock.shown(1000 + AWAY_GRACE_MS - 1), "carry-on");
  clock.hidden(5000);
  clock.hidden(6000);
  assert.equal(clock.due(5000 + AWAY_GRACE_MS), true, "the first hide starts the clock");
  assert.equal(clock.shown(5000 + AWAY_GRACE_MS), "finish");
  assert.equal(clock.due(99999), false, "shown again: the clock stops");
});

test("a save that cannot be played on is left alone, never a crash at launch", () => {
  const saved = markUnattended(handedToAuto(undefined, 89).save());
  const broken = { ...saved, decisions: [...saved.decisions, { kind: "choice", optionId: "no-such-option" }] };
  assert.equal(finishUnattended(broken), null, "a save that no longer replays");
  const storage = memoryStorage();
  storage.setItem(DUEL_SAVE_KEY, "{not json");
  assert.equal(finishSavedDuel(storage), null, "an unreadable save");
});

test("a save made under other rules is left for the mat to discard, never finished and filed", () => {
  const storage = memoryStorage();
  const saved = markUnattended(handedToAuto(undefined, 107).save());
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(saved));
  const { calls, deps } = countingDeps(storage);
  const file = (finished) => fileFinishedMatch(finished, deps);
  assert.equal(finishSavedDuel(storage, file, { rulesVersion: `${saved.setup.rulesVersion}-next` }), null);
  assert.equal(calls.result, 0);
  assert.ok(storage.getItem(DUEL_SAVE_KEY), "the save is left where it was");
  assert.ok(finishSavedDuel(storage, file, { rulesVersion: saved.setup.rulesVersion })?.filed, "the same rules finish it");
});
