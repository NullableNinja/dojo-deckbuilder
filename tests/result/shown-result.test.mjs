// A result on screen survives a reload or a tab the phone discarded (P1-08): while the result is up, its finished save is
// kept for the visit; at boot, on a play address, it is queued once as the same "result only" launch the Auto card's
// "See the result" uses, which reopens the result from the filing ledger and pays nothing twice.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
globalThis.window = { localStorage: memory, sessionStorage: memory, location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => memory);

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { clashData } = await import("../../app/mat/clash-engine.ts");
const { clearLaunch, peekLaunch, takeLaunch } = await import("../../app/play/launch-queue.ts");
const { finishedResultLaunch, keepShownResult, reopenShownResult } = await import("../../app/result/result-return.ts");
const { fileFinishedMatch, resultIdOf } = await import("../../app/result/match-filing.ts");
const { openingSession } = await import("../../app/mat/use-match-session.ts");

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

/** A Quick Duel the person plays to its end (each move the game's default), against the computer. */
function finishedDuel(seed = 7) {
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: [fighters[0], fighters[5]], humanSeats: [0], rulesVersion: "test", difficulty: "certified" });
  for (let beat = 0; beat < 20000 && !session.over; beat += 1) {
    if (!session.personToAct()) session.stepBots({ maxSteps: 1 });
    else if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  assert.ok(session.over);
  return session;
}
const finished = finishedDuel();
const saved = JSON.parse(JSON.stringify(finished.save()));
const reset = () => { data.clear(); clearLaunch(); };

test("a result on screen when the tab reloads opens again, once", () => {
  reset();
  keepShownResult(saved);
  assert.equal(reopenShownResult("#play/quick-duel"), true);
  assert.deepEqual(peekLaunch(), finishedResultLaunch(saved));
  assert.equal(peekLaunch().resultOnly, true);
  assert.equal(peekLaunch().restore.decisions.length, saved.decisions.length);
  takeLaunch();
  assert.equal(reopenShownResult("#play/quick-duel"), false, "a second reload does not reopen it again");
  assert.equal(peekLaunch(), null);
});

test("a result the player left is not reopened", () => {
  reset();
  const forget = keepShownResult(saved);
  forget();
  assert.equal(reopenShownResult("#play/quick-duel"), false);
  assert.equal(peekLaunch(), null);
});

test("a reload on another page drops it", () => {
  reset();
  keepShownResult(saved);
  assert.equal(reopenShownResult("#home"), false);
  assert.equal(reopenShownResult("#play"), false, "taken once: the address it was dropped on decides");
  assert.equal(peekLaunch(), null);
});

test("the reopened result pays nothing twice", async () => {
  reset();
  const session = finishedDuel(11);
  let paid = 0;
  const deps = { storage: memory, recordResult: () => { paid += 1; return { eligible: true, merit: 1 }; }, recordForge() {}, recordPersonnel() {}, fileDaily: () => true };
  const first = fileFinishedMatch(session, deps);
  const reopened = openingSession(finishedResultLaunch(session.save()), { rulesVersion: "test", table: {}, difficulty: "certified" }, null);
  assert.equal(reopened.arrivedFinished, true, "no K.O. beat: the player saw the ending already");
  assert.equal(resultIdOf(reopened.session), resultIdOf(session));
  assert.deepEqual(fileFinishedMatch(reopened.session, deps), first);
  // After a real reload nothing is in memory: a fresh copy of the filing module still finds the filing in storage.
  const reloaded = await import(`../../app/result/match-filing.ts?reload=${Date.now()}`);
  assert.deepEqual(reloaded.fileFinishedMatch(reopened.session, deps), first);
  assert.equal(paid, 1);
});

test("Auto's 'See the result' launch is unchanged", () => {
  const { setup } = saved;
  assert.deepEqual(finishedResultLaunch(saved), {
    resultOnly: true,
    mode: setup.mode, fighterId: setup.fighters[0], opponentId: setup.fighters[1] ?? setup.fighters[0],
    ...(setup.rosters ? { team: setup.rosters[0], opponentTeam: setup.rosters[1] } : {}),
    ...(setup.characterCards ? { characterCards: setup.characterCards } : {}),
    seed: setup.seed, table: setup.table ?? {}, difficulty: setup.difficulty ?? "certified",
    ...(setup.event ? { event: setup.event, restore: saved } : { restore: saved }),
  });
});
