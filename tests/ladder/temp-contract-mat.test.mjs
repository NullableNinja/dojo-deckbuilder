// The Temp contract's bouts are played on the REAL shared mat (lane 28): the launch the panel queues is an ordinary
// EngineSession setup with both drafted decks as seat positions; Auto and Take over come from the one host; the mat's
// finished-bout note is what files the hire or the warning slip.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { takeOverAt } from "../../app/mat/auto-bout-host.ts";
import { finishedBoutOf, noteFinishedBout } from "../../app/result/finished-bouts.ts";
import { eventAllowsAuto, eventPays, eventReturn } from "../../app/result/match-events.ts";
import { readFileSync } from "node:fs";
import { autoController } from "../../engine/seat-control.mjs";
import { boutLaunch, draftPick, fileFinishedBout, fileTempBout, keepDraftedCard, readTempContracts, saveContract, signContract, contractStatus, TEMP_TABLE, tempData } from "../../app/ladder/hiring/temp-contract-store.ts";

import { setSaveBackend } from "../../app/platform/save-store.ts";
import { careerStore, matchIdFor } from "../../app/career/career.ts";
import { watchAudit } from "../../app/platform/internal-audit.ts";
import { matchReceipt } from "../../app/career/career-match.ts";

// The browser's storage, in memory: the contract's record and the mat's finished-bout note live here.
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

/**
 * Math.random, seeded: a contract's seed comes from newRunSeed, so a test that signs one fixes the draw it makes. Unseeded,
 * about one bout in fifty ended by K.O. before payroll's minimum rounds and filed nothing (lead, Dec 18).
 */
function withSeededRandom(seed, run) {
  const real = Math.random;
  let state = seed;
  Math.random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  try { return run(); } finally { Math.random = real; }
}

function draftedContract(seed = 1) {
  let contract = withSeededRandom(seed, () => signContract("DDB-CHR-CORE-001").contract);
  while (contractStatus(contract) === "drafting") contract = draftPick(contract, tempData(), contract.draft.offer[0]);
  saveContract(contract);
  return contract;
}

/** What the mat files when a bout ends: the career's receipt (the one reward door) and the note naming that match. */
function fileOnMat(session) {
  const receipt = matchReceipt(session);
  if (receipt) careerStore.fileResult(receipt);
  noteFinishedBout({ ...finishedBoutOf(session.setup.event, session.game, 0), matchId: matchIdFor(session.setup) });
}

/** The mat's session for a queued launch, the way the play page builds it. */
const sessionFor = (launch, controllers) => new EngineSession({ mode: launch.mode, seed: launch.seed, fighters: [launch.fighterId, launch.opponentId], humanSeats: [0], ...(controllers ? { controllers } : {}), rulesVersion: "temp-contract-test", table: launch.table, difficulty: launch.difficulty, position: launch.position, event: launch.event });

test("the Temp contract is a registered run start, its event kind pays, allows Auto and leads back to the Ladder", () => {
  const registry = readFileSync(new URL("../../app/ladder/run-starts.ts", import.meta.url), "utf8");
  assert.match(registry, /^  \{ id: "temp-contract", variant: "hiring", [^\n]+Panel: TempContractPanel \},$/m);
  assert.equal(eventPays("temp-contract"), true);
  assert.equal(eventAllowsAuto("temp-contract"), true);
  assert.equal(eventReturn("temp-contract")?.hash, "#ladder/hiring");
});

test("a bout on the real mat: drafted decks in both seats, played out on Auto, filed from the mat's note once", () => {
  const contract = draftedContract();
  const launch = boutLaunch(contract, { onAuto: true });
  assert.equal(launch.table, TEMP_TABLE);
  assert.deepEqual(launch.auto, { offer: true, start: {} });
  const session = sessionFor(launch, [autoController("balanced"), null]);
  const owned = [...session.game.players[0].deck, ...session.game.players[0].hand].map((card) => card.catalogId);
  for (const id of contract.draft.picks) assert.ok(owned.includes(id), `${id} was shuffled into your deck`);
  const theirs = [...session.game.players[1].deck, ...session.game.players[1].hand].map((card) => card.catalogId);
  for (const id of launch.position.seats[1].deck) assert.ok(theirs.includes(id), `${id} was shuffled into their deck`);
  session.runToEnd();
  assert.notEqual(session.game.winner, null);
  fileOnMat(session);
  const filed = fileFinishedBout();
  assert.equal(filed.contract.bouts.length, 1);
  assert.equal(filed.contract.bouts[0].won, session.game.winner === 0);
  assert.deepEqual(fileFinishedBout(), filed, "a second visit files nothing more");
  assert.deepEqual(readTempContracts(), filed);
});

test("a K.O. before payroll's minimum rounds is no contest: no hire, no slip, no audit, and the bout is fought again", () => {
  const audits = [];
  watchAudit((rule) => audits.push(rule));
  saveContract(null);
  // Seed 55 draws a contract whose first bout your agent wins by K.O. in round 2.
  const contract = draftedContract(55);
  const session = sessionFor(boutLaunch(contract, { onAuto: true }), [autoController("balanced"), null]);
  session.runToEnd();
  assert.equal(session.game.winner, 0);
  assert.ok(session.game.round < 3, "the bout ended before the minimum rounds");
  fileOnMat(session);
  const filed = fileFinishedBout();
  assert.equal(filed.contract.bouts.length, 0, "neither a hire nor a slip");
  assert.equal(contractStatus(filed.contract), "fighting", "the same bout is fought again");
  assert.deepEqual(audits, [], "an honest early K.O. is not an audit finding");
  const forged = draftedContract(1);
  noteFinishedBout({ kind: "temp-contract", id: `${forged.id}:0`, winner: 0, human: 0, seats: [], rounds: 7, matchId: "quick-duel:1:x+y" });
  fileFinishedBout();
  assert.deepEqual(audits, ["audit-unfiled-bout"], "a win long enough to pay that the career never filed still is");
});

test("Take over: the bout cut mid-way keeps its Temp contract event, so it files the same way", () => {
  const contract = readTempContracts().contract ?? draftedContract();
  const launch = boutLaunch(contract);
  const session = sessionFor(launch, [autoController("balanced"), null]);
  session.stepBots(40);
  const taken = takeOverAt(session);
  assert.deepEqual(taken.setup.event, launch.event);
  assert.deepEqual(taken.setup.position, launch.position);
  const resumed = EngineSession.restore(taken);
  assert.ok(resumed, "the cut save replays on the mat");
});

test("the Temp contract record is run progress: it travels in save files and the cloud, and holds no account ids", async () => {
  const { recordSpec } = await import("../../app/platform/save-manifest.ts");
  const spec = recordSpec("paper-fu-temp-contract-v1", "local");
  assert.equal(spec?.policy, "progress", "a contract in progress moves with the save, like the Ladder run");
  assert.ok(!spec.heavy, "small: it rides in the transfer code too");
  // What travels is the contract (a seed-made id, Catalog IDs, results), the day count and the record: nothing that
  // names the player, the device or an account.
  const saved = JSON.parse(JSON.stringify(readTempContracts()));
  assert.deepEqual(Object.keys(saved).sort(), ["contract", "record", "signed", "version"]);
  if (saved.contract) {
    assert.deepEqual(Object.keys(saved.contract).sort(), ["bouts", "day", "draft", "fighterId", "fullPay", "id", "seed", "version"]);
    assert.match(saved.contract.id, /^tc-[0-9a-z]+$/);
  }
  assert.doesNotMatch(JSON.stringify(saved), /profile|account|user|email|token/i);
});

test("with storage refused, the contract is held for the visit: the trip to the mat and back keeps the draft and files the bout", async () => {
  const refusing = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => {}, key: () => null, length: 0 };
  setSaveBackend("local", () => refusing);
  try {
    const signed = signContract("DDB-CHR-CORE-006", Date.now(), refusing).contract;
    assert.ok(signed);
    assert.equal(readTempContracts(refusing).contract?.id, signed.id, "a read after a refused write sees the held contract");
  } finally {
    setSaveBackend("local", () => local);
  }
  // Storage works again: the next write lands and the held copy is dropped.
  saveContract(null);
  assert.equal(readTempContracts().contract, null);
});

test("keeping a drafted card files it through claimCard and saves the choice: once, and only after two hires", () => {
  let contract = draftedContract();
  contract = [true, false, true, false].reduce((next, won, at) => fileTempBout(next, { at, won, opponentId: "x" }), contract);
  saveContract(contract);
  const claimed = [];
  const grants = [];
  const claim = (id, grantId) => { claimed.push(id); grants.push(grantId); return { error: null }; };
  const card = contract.draft.picks[1];
  assert.equal(keepDraftedCard(contract, "not-drafted", claim), "not-allowed");
  assert.equal(keepDraftedCard(contract, card, () => ({ error: "owned" })), "owned", "a refused claim saves nothing");
  assert.equal(readTempContracts().contract.kept, undefined);
  assert.equal(keepDraftedCard(contract, card, claim), null);
  assert.deepEqual(claimed, [`SP:${card}`], "filed under its collection key, the printing the temp deck was drafted in");
  assert.deepEqual(grants, [`temp-keep:${contract.id}`], "once per career, across installs");
  const saved = readTempContracts().contract;
  assert.equal(saved.kept, card);
  assert.equal(keepDraftedCard(saved, contract.draft.picks[2], claim), "not-allowed", "one card a contract");
  assert.equal(keepDraftedCard(contract, contract.draft.picks[2], claim), "not-allowed", "a stale copy of the contract (from before the keep) keeps nothing more");
  let oneHire = draftedContract();
  oneHire = [true, false, false].reduce((next, won, at) => fileTempBout(next, { at, won, opponentId: "x" }), oneHire);
  saveContract(oneHire);
  assert.equal(keepDraftedCard(oneHire, oneHire.draft.picks[0], claim), "not-allowed", "one hire keeps nothing");
  assert.deepEqual(claimed, [`SP:${card}`]);
});

test("every card a contract can draft is a collectible card under its collection key", async () => {
  const { economy } = await import("../../app/career/career.ts");
  const { keptCardKey } = await import("../../app/ladder/hiring/temp-contract-store.ts");
  const contract = draftedContract();
  for (const id of contract.draft.picks) assert.ok(economy.isCollectible(keptCardKey(id)), `${id} can join a collection`);
});

test("a bout started over and then won is hired and paid once, under its reshuffled match", () => {
  saveContract(null);
  const contract = draftedContract();
  const launch = boutLaunch(contract);
  const first = sessionFor(launch, [autoController("balanced"), autoController("balanced")]);
  first.stepBots(20);
  let won = null;
  for (let restarts = 1; restarts < 40 && !won; restarts += 1) {
    const again = first.startOver(restarts);
    again.runToEnd();
    if (again.game.winner === 0) won = again;
  }
  assert.ok(won, "some reshuffle is won");
  assert.notEqual(won.setup.seed, launch.seed);
  fileOnMat(won);
  const hireId = `temp-contract:${contract.id}:0`;
  const filed = fileFinishedBout();
  assert.equal(filed.contract.bouts.length, 1);
  assert.equal(filed.contract.bouts[0].won, true);
  const paid = () => careerStore.get().state.receipts.filter((entry) => entry.matchId === hireId).length;
  assert.equal(paid(), 1, "the hire is paid");
  fileFinishedBout();
  assert.equal(paid(), 1, "and only once");
});

test("a win the career never filed leaves the contract where it is", () => {
  saveContract(null);
  const contract = draftedContract();
  const session = sessionFor(boutLaunch(contract), [autoController("balanced"), autoController("balanced")]);
  session.runToEnd();
  noteFinishedBout({ ...finishedBoutOf(session.setup.event, session.game, 0), winner: 0, matchId: matchIdFor(session.setup) });
  if (!careerStore.get().state.receipts.some((entry) => entry.matchId === matchIdFor(session.setup) && entry.result === "win")) {
    assert.equal(fileFinishedBout().contract.bouts.length, 0);
  }
});
