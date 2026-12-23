// A result on screen survives a reload or a tab the phone discarded (P1-08): while the result is up, its finished save is
// kept for the visit; at boot, on a play address, it is queued once as the same "result only" launch the Auto card's
// "See the result" uses, which reopens the result from the filing ledger and pays nothing twice. It reopens only for the
// player who is in, only while its filing is still in that player's ledger, and only the same day: a sign-out, an
// account switch, an evicted filing or a stale record drops it, so nothing can be filed into someone else's career.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

import { readFileSync } from "node:fs";

/** A storage area of its own: the device's saves and the visit (tab) storage never share keys. */
function area() {
  const data = new Map();
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
const memory = area();
const visit = area();
globalThis.window = { localStorage: memory, sessionStorage: visit, location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend, saveKey } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => visit);

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { clashData } = await import("../../app/mat/clash-engine.ts");
const { clearLaunch, peekLaunch, takeLaunch } = await import("../../app/play/launch-queue.ts");
const { finishedResultLaunch, keepShownFor, keepShownResult, reopenShownResult, reopenShownResultSafely } = await import("../../app/result/result-return.ts");
const { fileFinishedMatch } = await import("../../app/result/match-filing.ts");
const { resultIdOf } = await import("../../app/result/result-id.ts");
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
const resultId = resultIdOf(finished);
const LEDGER = saveKey("filed-matches-v1");
const SLOTS = saveKey("paper-fu-slots-v1");
const HOUR = 60 * 60 * 1000;
/** The records in use belong to `owner` (null: the guest), and `filed` are the result ids in their filing ledger. */
function playerIn(owner, filed = [resultId]) {
  memory.data.clear(); visit.data.clear(); clearLaunch();
  memory.setItem(SLOTS, JSON.stringify({ version: 1, owner, guestOffered: true, pending: null }));
  memory.setItem(LEDGER, JSON.stringify(filed.map((id) => ({ resultId: id, payroll: null }))));
}
const reset = () => playerIn("account-a");

test("a result on screen when the tab reloads opens again, once", () => {
  reset();
  keepShownResult(saved, resultId);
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
  const forget = keepShownResult(saved, resultId);
  forget();
  assert.equal(reopenShownResult("#play/quick-duel"), false);
  assert.equal(peekLaunch(), null);
});

test("a reload on another page drops it", () => {
  reset();
  keepShownResult(saved, resultId);
  assert.equal(reopenShownResult("#home"), false);
  assert.equal(reopenShownResult("#play"), false, "taken once: the address it was dropped on decides");
  assert.equal(peekLaunch(), null);
});

test("the reopened result pays nothing twice", async () => {
  reset();
  const session = finishedDuel(11);
  let paid = 0;
  memory.data.delete(LEDGER);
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

test("a sign-out or another account in the same tab drops it: nothing reopens, nothing is filed into their career", () => {
  playerIn("account-a");
  keepShownResult(saved, resultId);
  // The tab reloads after a sign-out (the guest's records come back) or a sign-in as B in another tab.
  for (const nextOwner of [null, "account-b"]) {
    playerIn("account-a");
    keepShownResult(saved, resultId);
    memory.setItem(SLOTS, JSON.stringify({ version: 1, owner: nextOwner, guestOffered: true, pending: null }));
    assert.equal(reopenShownResult("#play/quick-duel"), false, `owner ${nextOwner}`);
    assert.equal(peekLaunch(), null);
  }
});

test("a result whose filing is no longer in the player's ledger is not reopened (it would be filed again)", () => {
  playerIn("account-a", ["something-else"]);
  keepShownResult(saved, resultId);
  assert.equal(reopenShownResult("#play/quick-duel"), false);
  assert.equal(peekLaunch(), null);
});

test("a result kept on an earlier day is dropped", () => {
  reset();
  const at = Date.parse("2026-12-18T09:00:00Z");
  keepShownResult(saved, resultId, at);
  assert.equal(reopenShownResult("#play/quick-duel", at + 13 * HOUR), false);
  keepShownResult(saved, resultId, at);
  assert.equal(reopenShownResult("#play/quick-duel", at + HOUR), true, "within the visit it reopens");
});

test("a damaged record never stops the game from starting", () => {
  reset();
  for (const raw of ['{"setup":{}}', '{"saved":{"setup":{}},"resultId":"x","owner":"account-a","at":0}', "not json", '{"saved":null}']) {
    visit.setItem(saveKey("paper-fu-result-shown-v1"), raw);
    assert.doesNotThrow(() => reopenShownResult("#play/quick-duel"), raw);
    assert.equal(peekLaunch(), null, raw);
  }
});

test("the result screen keeps what it shows: only a filed result that is not between friends, and forgets it when it goes", () => {
  const SHOWN = saveKey("paper-fu-result-shown-v1");
  reset();
  const forget = keepShownFor({ saved, filed: { resultId }, friendly: false });
  assert.equal(JSON.parse(visit.getItem(SHOWN)).resultId, resultId, "kept with the id it was filed under");
  forget();
  assert.equal(visit.getItem(SHOWN), null, "leaving the result forgets it");
  for (const props of [{ saved, filed: null, friendly: false }, { saved, filed: { resultId }, friendly: true }, { saved: undefined, filed: { resultId }, friendly: false }]) {
    assert.equal(keepShownFor(props), undefined);
    assert.equal(visit.getItem(SHOWN), null, JSON.stringify({ filed: Boolean(props.filed), friendly: props.friendly, saved: Boolean(props.saved) }));
  }
});

test("a result kept exactly 12 hours ago, or 'later' than now (the clock moved back), is dropped", () => {
  const at = Date.parse("2026-12-18T09:00:00Z");
  reset();
  keepShownResult(saved, resultId, at);
  assert.equal(reopenShownResult("#play/quick-duel", at + 12 * HOUR), false, "12 hours is no longer the same sitting");
  reset();
  keepShownResult(saved, resultId, at);
  assert.equal(reopenShownResult("#play/quick-duel", at - 1), false, "a clock moved back cannot make a record look fresh");
  assert.equal(peekLaunch(), null);
});

test("boot survives a reopen that throws: the failure is named and the game starts as usual", () => {
  reset();
  let reopened = false;
  assert.doesNotThrow(() => { reopened = reopenShownResultSafely(() => { throw new Error("damaged"); }); });
  assert.equal(reopened, false);
  assert.equal(reopenShownResultSafely(() => true), true, "a reopen that works is reported");
});

test("the wiring: the result screen and boot call the tested functions", () => {
  const result = readFileSync(new URL("../../app/result/match-result.tsx", import.meta.url), "utf8");
  assert.match(result, /^\s*useEffect\(\(\) => keepShownFor\(\{ saved: props\.saved, filed: props\.filed, friendly: props\.friendly \}\), \[props\.saved, props\.filed\?\.resultId, props\.friendly\]\);/m,
    "MatchResult keeps what it shows, and again when its filing arrives after it mounts");
  const boot = readFileSync(new URL("../../src/main.tsx", import.meta.url), "utf8");
  assert.match(boot, /^reopenShownResultSafely\(\);$/m, "boot reopens the kept result through the guard");
  assert.ok(boot.indexOf("prepareSaves();") < boot.indexOf("reopenShownResultSafely();"), "after the saves are prepared");
});
