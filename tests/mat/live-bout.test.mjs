// The live bout pop-up (docs/auto-battle-reel-plan.md §5): a match handed to Auto and left keeps playing in the shell's
// pop-up as a view of the very same engine session. It ends decision for decision as the mat would have; Take over and
// Watch on the mat hand the same object back at the exact decision; filing happens once; one bout at a time; a reload
// picks the pop-up up again (or shows the result of a bout finished while the tab was away).
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { LiveBout } from "../../app/mat/live-bout.ts";
import { DUEL_SAVE_KEY, finishSavedDuel, readFinishedAway } from "../../app/mat/auto-runner.ts";
import { reelSaveWaiting } from "../../app/mat/auto-finished.ts";
import { autoWait, AUTO_BEAT_MS } from "../../app/mat/auto-battle-controls.ts";
import { BEAT_MS } from "../../app/mat/bout-reel.ts";
import { fileFinishedMatch } from "../../app/result/match-filing.ts";
import { resultIdOf } from "../../app/result/result-id.ts";
import { duelSaveToResume, savedMatchFrom } from "../../app/mat/saved-match.ts";
import { readFileSync } from "node:fs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** A clock the test moves by hand: timers run in time order when it advances. */
function fakeClock() {
  let now = 0;
  let serial = 0;
  const due = new Map();
  return {
    schedule: (run, ms) => { serial += 1; due.set(serial, { at: now + Math.max(0, ms), run, serial }); return serial; },
    cancel: (handle) => { due.delete(handle); },
    now: () => now,
    pending: () => due.size,
    /** Run every timer due within `ms`, in order (timers they schedule included). */
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...due.values()].filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at || a.serial - b.serial)[0];
        if (!next) break;
        due.delete(next.serial);
        now = next.at;
        next.run();
      }
      now = end;
    },
    /** Run timers until none is left (bounded). */
    drain(limit = 200000) {
      for (let guard = 0; guard < limit && due.size; guard += 1) this.advance(Math.min(...[...due.values()].map((timer) => timer.at)) - now);
    },
  };
}

function setup({ hidden = () => false, file } = {}) {
  const clock = fakeClock();
  const storage = memoryStorage();
  const visit = memoryStorage();
  const filings = [];
  let speed = 1;
  let announced = 0;
  const deps = {
    clock, storage, visit, hidden,
    file: file ?? ((session) => { const filed = fileFinishedMatch(session, filingDeps(storage, filings)); return filed; }),
    announceLive: () => { announced += 1; },
    readSpeed: () => speed,
    writeSpeed: (next) => { speed = next; },
  };
  return { clock, storage, visit, filings, bout: new LiveBout(deps), announced: () => announced };
}

/** Stores that count what they were asked to file. */
function filingDeps(storage, filings) {
  return {
    storage,
    recordResult: (session) => { filings.push(resultIdOf(session)); return { eligible: true, merit: 10, lines: [] }; },
    recordForge: () => {},
    recordPersonnel: () => {},
    fileDaily: () => true,
  };
}

/** A match a person starts, then hands to Auto mid-bout (the mat's state when the player leaves). */
function handedToAuto(seed = 83, { mode = "quick-duel", seats = 2, played = 25 } = {}) {
  const session = new EngineSession({ mode, seed, fighters: fighters.slice(4, 4 + seats), humanSeats: [0], rulesVersion: "test", difficulty: "certified", table: { tempo: true, locations: true } });
  for (let guard = 0; guard < 2000 && session.decisions.length < played; guard += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  session.setController(0, { kind: "auto", style: "balanced" });
  return session;
}

/** The same match restored from its save and run straight to the end: what the mat would have played. */
function playedOnTheMat(session) {
  const copy = EngineSession.restore(JSON.parse(JSON.stringify(session.save())));
  copy.runToEnd();
  return copy;
}

const fingerprint = (session) => ({ decisions: session.decisions, events: session.game.events.length, winner: session.game.winner, rng: JSON.stringify(session.game.rng ?? session.game.random ?? null) });

test("the pop-up drives the very same session and ends it decision for decision as the mat would", () => {
  const { bout, clock } = setup();
  const session = handedToAuto();
  const expected = playedOnTheMat(session);
  assert.equal(bout.adopt(session, "leave"), true);
  assert.equal(bout.live, session, "the same object, not a copy");
  // Speed changes, small / open and a hidden blip under the grace period change nothing in the game.
  clock.advance(5000);
  bout.setSpeed(4);
  bout.minimise();
  bout.pageHidden(clock.now());
  clock.advance(1200);
  bout.pageShown(clock.now());
  bout.expand();
  bout.setSpeed(2);
  clock.drain();
  assert.equal(session.over, true);
  assert.equal(bout.snapshot().status, "finished");
  assert.deepEqual(fingerprint(session), fingerprint(expected));
});

test("Skip to result at any step ends the same bout", () => {
  const { bout, clock } = setup();
  const session = handedToAuto(91);
  const expected = playedOnTheMat(session);
  bout.adopt(session, "back");
  clock.advance(7000);
  bout.skip();
  assert.equal(bout.snapshot().status, "finished");
  assert.equal(bout.snapshot().endedAway, false, "ended before the player's eyes: no \"While you were away\"");
  assert.deepEqual(fingerprint(session), fingerprint(expected));
});

test("the beats shown come from the session's own events, and the stage's HP is the game's", () => {
  const { bout, clock } = setup();
  const session = handedToAuto(57);
  bout.adopt(session, "leave");
  let strikes = 0;
  const seen = new Set();
  const unsubscribe = bout.subscribe(() => {
    const { beat, beatKey } = bout.snapshot();
    if (beat?.kind !== "attack" || seen.has(beatKey)) return;
    seen.add(beatKey);
    strikes += 1;
    const event = session.game.events[beat.at];
    assert.equal(event.type, "attack");
    assert.equal(Math.max(0, Number(event.damage) || 0), beat.damage);
  });
  clock.drain();
  unsubscribe();
  assert.ok(strikes > 0, "strikes were shown");
  const { hp } = bout.snapshot();
  assert.deepEqual([...hp], [Math.max(0, session.game.players[0].hp), Math.max(0, session.game.players[1].hp)]);
});

test("Take over hands back the very object at the exact decision, with one control entry added", () => {
  const { bout, clock, storage } = setup();
  const session = handedToAuto(77);
  bout.adopt(session, "leave");
  clock.advance(4000);
  const decisions = session.decisions.length;
  const control = session.control.length;
  const back = bout.release("take-over");
  assert.equal(back, session);
  assert.equal(session.decisions.length, decisions, "no decision made or lost on the way back");
  assert.equal(session.control.length, control + 1, "Take over appends exactly one change of hands");
  assert.deepEqual(session.controllerOf(0), { kind: "person" });
  assert.equal(bout.snapshot().status, "idle");
  clock.drain();
  assert.equal(session.decisions.length, decisions, "the pop-up stopped pacing it");
  const saved = JSON.parse(storage.getItem(DUEL_SAVE_KEY));
  assert.equal(saved.reel, undefined, "an ordinary duel again");
  assert.equal(saved.decisions.length, decisions);
  // The mat claims it once, and only for the match it holds.
  assert.equal(bout.peekReleased(saved)?.session, session);
  assert.equal(bout.peekReleased({ ...saved, decisions: [] }), null);
  bout.clearReleased();
  assert.equal(bout.peekReleased(saved), null);
});

test("Watch on the mat hands it back still on Auto", () => {
  const { bout, clock } = setup();
  const session = handedToAuto(78);
  bout.adopt(session, "leave");
  clock.advance(3000);
  const back = bout.release("watch");
  assert.equal(back, session);
  assert.equal(session.controllerOf(0).kind, "auto");
  assert.equal(bout.peekReleased(session.save()).mode, "watch");
});

test("a bout is filed exactly once, whoever else tries", () => {
  const { bout, clock, storage, filings } = setup();
  const session = handedToAuto(64);
  bout.adopt(session, "leave");
  clock.drain();
  assert.equal(bout.snapshot().status, "finished");
  assert.deepEqual(filings, [resultIdOf(session)]);
  assert.equal(storage.getItem(DUEL_SAVE_KEY), null, "the duel save is cleared");
  assert.equal(readFinishedAway(storage)?.saved.decisions.length, session.decisions.length, "the result waits until Done");
  // A second finish, a boot finish and the mat's own filing all find it filed.
  bout.skip();
  assert.equal(finishSavedDuel(storage, (finished) => fileFinishedMatch(finished, filingDeps(storage, filings))), null);
  fileFinishedMatch(session, filingDeps(storage, filings));
  assert.deepEqual(filings, [resultIdOf(session)]);
  bout.dismiss();
  assert.equal(bout.snapshot().status, "idle");
  assert.equal(readFinishedAway(storage), null);
});

test("a running Auto bout cannot overwrite or delete a newer saved match", () => {
  const { bout, clock, storage, filings } = setup();
  const session = handedToAuto(68);
  bout.adopt(session, "leave");
  const other = handedToAuto(69).restart();
  const parked = JSON.stringify(other.save());
  storage.setItem(DUEL_SAVE_KEY, parked);

  bout.pageHidden(clock.now());
  clock.advance(1200);
  bout.pageShown(clock.now());
  assert.equal(storage.getItem(DUEL_SAVE_KEY), parked);
  assert.equal(bout.replacementSave, parked);
  assert.equal(bout.release("take-over"), null);
  assert.equal(bout.live, session);

  bout.skip();
  assert.equal(bout.snapshot().status, "finished");
  assert.deepEqual(filings, [resultIdOf(session)]);
  assert.equal(readFinishedAway(storage)?.saved.setup.seed, session.setup.seed);
  assert.equal(storage.getItem(DUEL_SAVE_KEY), parked);
});

test("an explicit replacement releases the Auto bout at its current decision", () => {
  const { bout, storage } = setup();
  const session = handedToAuto(70);
  bout.adopt(session, "leave");
  const parked = JSON.stringify(handedToAuto(71).restart().save());
  storage.setItem(DUEL_SAVE_KEY, parked);
  const decisions = session.decisions.length;

  assert.equal(bout.release("watch"), null);
  assert.equal(storage.getItem(DUEL_SAVE_KEY), parked);
  assert.equal(bout.release("watch", parked), session);
  const saved = JSON.parse(storage.getItem(DUEL_SAVE_KEY));
  assert.equal(saved.setup.seed, session.setup.seed);
  assert.equal(saved.decisions.length, decisions);
  assert.equal(saved.reel, undefined);
  assert.equal(bout.peekReleased(saved)?.session, session);
});

test("hidden three seconds or more, the bout is finished at once and filed once", () => {
  let hidden = false;
  const { bout, clock, storage, filings } = setup({ hidden: () => hidden });
  const session = handedToAuto(66);
  const expected = playedOnTheMat(session);
  bout.adopt(session, "leave");
  clock.advance(2000);
  hidden = true;
  bout.pageHidden(clock.now());
  assert.equal(JSON.parse(storage.getItem(DUEL_SAVE_KEY)).unattended, true, "marked at once, so a closed tab finishes at boot");
  clock.advance(3000);
  assert.equal(bout.snapshot().status, "finished");
  assert.equal(bout.snapshot().endedAway, true);
  hidden = false;
  bout.pageShown(clock.now());
  assert.equal(filings.length, 1);
  assert.deepEqual(fingerprint(session), fingerprint(expected));
});

test("one bout at a time: a second adoption is refused until the first is over", () => {
  const { bout, clock } = setup();
  const first = handedToAuto(70);
  const second = handedToAuto(71);
  assert.equal(bout.adopt(first, "leave"), true);
  assert.equal(bout.adopt(second, "leave"), false);
  // Finish it now: the live bout is filed, then the new one may move in.
  bout.skip();
  assert.equal(first.over, true);
  assert.equal(bout.adopt(second, "back"), true);
  assert.equal(bout.live, second);
  clock.drain();
});

test("a match a person must play is never adopted", () => {
  const { bout } = setup();
  const session = handedToAuto(72);
  session.setController(0, { kind: "person" });
  assert.equal(bout.adopt(session, "leave"), false);
});

test("reload: a pop-up save picks up on Auto, even one left unattended by a hidden page", () => {
  const first = setup();
  const session = handedToAuto(73);
  first.bout.adopt(session, "leave");
  first.clock.advance(3000);
  const saved = JSON.parse(first.storage.getItem(DUEL_SAVE_KEY));
  assert.equal(saved.reel, true);
  assert.equal(duelSaveToResume(JSON.stringify(saved)), false, "Play opens its setup, not the mat");
  assert.equal(savedMatchFrom(JSON.stringify(saved), "test"), null, "Home does not offer it as a kept match");

  const reloaded = setup();
  const rawSave = JSON.stringify(saved);
  const parked = JSON.stringify(handedToAuto(76).restart().save());
  reloaded.storage.setItem(DUEL_SAVE_KEY, parked);
  assert.equal(reloaded.bout.resumeSaved(saved, rawSave), false, "a late reload cannot claim a newer match");
  assert.equal(reloaded.storage.getItem(DUEL_SAVE_KEY), parked);
  reloaded.storage.setItem(DUEL_SAVE_KEY, rawSave);
  assert.equal(reloaded.bout.resumeSaved(saved, rawSave), true);
  assert.equal(reloaded.bout.live.decisions.length, saved.decisions.length);
  reloaded.clock.drain();
  assert.equal(reloaded.bout.snapshot().status, "finished");
  assert.deepEqual(reloaded.bout.live ?? null, null);

  // Reloaded or closed while hidden (owner, Dec 17): the save is marked unattended, and it resumes where it was, on
  // Auto, with nothing filed; the next save drops the mark, so no turn counts as skipped.
  const away = setup();
  const unattendedRaw = JSON.stringify({ ...saved, unattended: true });
  away.storage.setItem(DUEL_SAVE_KEY, unattendedRaw);
  assert.equal(reelSaveWaiting(away.storage), true, "the pop-up picks it up");
  assert.equal(away.bout.resumeSaved(JSON.parse(unattendedRaw), unattendedRaw), true);
  assert.equal(away.bout.live.decisions.length, saved.decisions.length, "where it was");
  assert.equal(away.filings.length, 0, "nothing was filed at launch");
  assert.equal(JSON.parse(away.storage.getItem(DUEL_SAVE_KEY)).unattended, undefined, "the resumed save is attended again");
  away.clock.drain();
  assert.equal(away.bout.snapshot().status, "finished");
  assert.equal(away.bout.snapshot().endedAway, false, "watched to its end, not finished away");
});

test("a save left to Auto with no pop-up to play it is still finished and shows its result (the fallback)", () => {
  const first = setup();
  first.bout.adopt(handedToAuto(73), "leave");
  first.clock.advance(3000);
  const unattended = { ...JSON.parse(first.storage.getItem(DUEL_SAVE_KEY)), unattended: true };
  const away = setup();
  away.storage.setItem(DUEL_SAVE_KEY, JSON.stringify(unattended));
  assert.equal(duelSaveToResume(JSON.stringify(unattended)), true, "the mat may still open it");
  const finished = finishSavedDuel(away.storage, (match) => fileFinishedMatch(match, filingDeps(away.storage, away.filings)));
  assert.ok(finished);
  away.bout.showFinished(finished);
  assert.equal(away.bout.snapshot().status, "finished");
  assert.equal(away.bout.snapshot().endedAway, true);
  assert.equal(away.bout.snapshot().beat.kind, "finish");
});

test("the mat resumes a save left to Auto where it was, instead of finishing it at launch (owner, Dec 17)", () => {
  const source = readFileSync(new URL("../../app/mat/use-match-session.ts", import.meta.url), "utf8");
  const opening = source.slice(source.indexOf("export function openingSession"), source.indexOf("/** Where \"Hand it to Auto and go\""));
  assert.match(opening, /return \{ session: checked\.session \};\n\}/, "the save itself is restored, as it was");
  assert.doesNotMatch(opening, /unattended && session\?\.allOnAuto\(\)/, "no longer opened finished");
});

test("pace: after a strike the wait is the beat at that speed or the mat's floor, whichever is longer", () => {
  const { bout, clock } = setup();
  const session = handedToAuto(74);
  bout.adopt(session, "leave");
  assert.equal(clock.pending(), 1, "one step is waiting");
  const floor = autoWait({ speed: 1, beatLeft: 0, gap: 250, autoToAct: session.waitingOn() === 0 });
  const decisions = session.decisions.length;
  clock.advance(floor - 1);
  assert.equal(session.decisions.length, decisions, "nothing before the floor");
  clock.advance(1);
  assert.ok(session.decisions.length > decisions || session.game.events.length > 0);
  assert.ok(BEAT_MS.attack > AUTO_BEAT_MS, "a strike on screen outlasts the floor at 1×");
  assert.equal(autoWait({ speed: 2, beatLeft: BEAT_MS.attack / 2, gap: 250, autoToAct: true }), Math.round(BEAT_MS.attack / 2 + 125));
});

test("a crowd's stage is chosen from seats and exchanges, never from IDs", () => {
  const source = readFileSync(new URL("../../app/mat/live-reel.ts", import.meta.url), "utf8") + readFileSync(new URL("../../app/mat/live-bout.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /catalogId\s*===|\.id\s*===\s*["']|fighters\.includes\(["']/);
  const { bout, clock } = setup();
  const session = handedToAuto(75, { mode: "standard-clash", seats: 4, played: 15 });
  if (session.over || !bout.adopt(session, "leave")) return;
  clock.advance(20000);
  const { fighters, crowd } = bout.snapshot();
  assert.equal(fighters[0].name, session.game.players[0].character.name.split(",")[0], "the player is on the left");
  assert.equal(crowd.length, 2, "the other two fighters are listed under the stage");
  bout.skip();
});
