// Job Board Phase 3 (docs/cleanup/job-board-case-study.md §4.2, items 9 and 10): each contract's bonus clause is a
// clause from content/scoring.json, judged by engine/scoring.mjs over the bout's own engine record (never a card ID or
// name), and paid once with the fee through the earn-rules reader; a Story epilogue is posted through
// `requires.worldFlag` and stays on the board until it is done once.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setSaveBackend } from "../../app/platform/save-store.ts";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { judgeClause } from "../../engine/scoring.mjs";

function memoryStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: (index) => [...map.keys()][index] ?? null, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), clear: () => map.clear() };
}
setSaveBackend("local", () => memoryStorage());

const { careerStore } = await import("../../app/career/career.ts");
const { settleContract } = await import("../../app/today/job-settle.ts");
const { BOARD, boardFor, contractById, isEpilogue, shiftDay, TIERS } = await import("../../app/today/job-board.ts");
const { postings } = await import("../../app/today/job-support.ts");
const { bonusClauseOf } = await import("../../app/today/job-bout.ts");
const { BONUS_CLAUSE_BY_HAND_ONLY, BONUS_CLAUSE_PAY, BONUS_CLAUSE_RULE } = await import("../../app/today/job-pay.ts");
const { completeContract, emptyJobProgress } = await import("../../app/today/job-progress.ts");

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const scoring = read("content/scoring.json");
const packs = read("content/packs.json");
const clauseIds = new Set(scoring.clauses.map((clause) => clause.id));
const data = await loadSecondPrintingGameData({ starters: "canonical" });

/** A seeded engine bout's record for `seat`, the shape the mat files (app/result/match-filing.ts). */
const boutOf = (result, seat) => ({ seat, events: result.events, winner: result.winner, rounds: result.rounds, players: result.players.map((player) => ({ id: player.id, hp: player.hp })) });
/** The first seeded bout `seat` wins where the clause `passes` (true) or fails (false). */
function boutWhere(clause, passes) {
  for (let seed = 1; seed < 400; seed += 1) {
    const result = new SecondPrintingGame(data, { seed }).run();
    for (const seat of [0, 1]) if (result.winner === seat && judgeClause(clause, result, seat).passed === passes) return boutOf(result, seat);
  }
  throw new Error(`no seeded bout where ${clause.id} ${passes ? "passes" : "fails"}`);
}

test("every tier names a bonus clause in content/scoring.json, and every contract's own bonus is one too", () => {
  for (const tier of TIERS) assert.ok(clauseIds.has(BOARD.tiers[tier].bonus), `${tier}: ${BOARD.tiers[tier].bonus}`);
  for (const contract of BOARD.contracts) {
    if (contract.bonus !== undefined && contract.bonus !== null) assert.ok(clauseIds.has(contract.bonus), `${contract.id}: ${contract.bonus}`);
    assert.ok(bonusClauseOf(contract) === null || clauseIds.has(bonusClauseOf(contract).id), contract.id);
  }
  const routine = BOARD.contracts.find((contract) => contract.tier === "routine");
  assert.equal(bonusClauseOf(routine).id, BOARD.tiers.routine.bonus, "absent: the tier's clause");
  assert.equal(bonusClauseOf({ ...routine, bonus: "win-with-10-hp" }).id, "win-with-10-hp", "its own clause");
  assert.equal(bonusClauseOf({ ...routine, bonus: null }), null, "null: none");
});

test("clauses are judged from engine events only: no card ID or name in the Job Board's clause code or data", () => {
  const code = ["app/today/job-settle.ts", "app/today/job-board.ts"].map((path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(code, /DDB-[A-Z]{3}-/, "no catalog ID in the clause code");
  for (const tier of TIERS) {
    const clause = scoring.clauses.find((entry) => entry.id === BOARD.tiers[tier].bonus);
    assert.doesNotMatch(JSON.stringify(clause), /DDB-|"card"|"name"/, `${clause.id} reads the log, never a card`);
  }
});

test("the bonus clause pays through the earn-rules reader, never Merit, once per contract per posted day", () => {
  const rule = packs.earnRules.ideas.rules.find((entry) => entry.id === BONUS_CLAUSE_RULE);
  assert.ok(rule, "one idea pay rule in content/packs.json earnRules.ideas");
  assert.deepEqual(BONUS_CLAUSE_PAY, rule.enabled ? rule.grants : {});
  assert.equal(BONUS_CLAUSE_PAY.merit, undefined, "no Merit: the Job Board stays at or below the Ladder an hour");
  assert.equal(packs.earnRules.jobBoard.bonusClause, undefined, "no second constants key");
});

test("a won bout that meets its clause pays the bonus with the fee, by hand or on Auto; a rematch or a miss pays none", () => {
  careerStore.get();
  assert.equal(careerStore.get().status, "career");
  const day = "2026-12-14";
  const contract = BOARD.contracts.find((entry) => entry.tier === "standard" && entry.bonus === undefined);
  const clause = bonusClauseOf(contract);
  const met = boutWhere(clause, true);
  const stubs = () => careerStore.get().state.wallet["ticket-stub"] ?? 0;

  const before = stubs();
  const first = settleContract(day, contract, ["DDB-CHR-CORE-020"], { record: met, byHand: true });
  assert.ok(first.payroll?.eligible, "the fee pays");
  assert.equal(first.bonus.met, true);
  assert.equal(first.bonus.label, clause.label);
  assert.ok(first.bonus.pay?.eligible, "the clause pays");
  assert.equal(stubs() - before, BONUS_CLAUSE_PAY["ticket-stub"] ?? 0, "a Standard fee pays no stub, so the one stub is the clause's");

  const rematch = settleContract(day, contract, ["DDB-CHR-CORE-020"], { record: met, byHand: true });
  assert.equal(rematch.bonus.met, true);
  assert.equal(rematch.bonus.pay, null, "a rematch on the same day never pays it again");

  const other = BOARD.contracts.find((entry) => entry.tier === "standard" && entry.id !== contract.id && entry.bonus === undefined);
  const byAuto = settleContract(day, other, ["DDB-CHR-CORE-020"], { record: met, byHand: false });
  assert.ok(byAuto.payroll?.eligible, "Auto's win earns the fee");
  // Owner, Dec 17 ("STOP PENALIZING AUTO"): the rule's byHandOnly is off, so a clause Auto meets pays too.
  assert.equal(BONUS_CLAUSE_BY_HAND_ONLY, false);
  assert.ok(byAuto.bonus.pay?.eligible, "and the bonus, once, with the fee");

  const third = BOARD.contracts.find((entry) => entry.tier === "standard" && ![contract.id, other.id].includes(entry.id) && entry.bonus === undefined);
  const missed = settleContract(day, third, ["DDB-CHR-CORE-020"], { record: boutWhere(clause, false), byHand: true });
  assert.equal(missed.bonus.met, false);
  assert.equal(missed.bonus.pay, null);

  const noRecord = settleContract("2026-12-15", contract, ["DDB-CHR-CORE-020"]);
  assert.equal(noRecord.bonus, null, "an older filing without the bout's record judges nothing");
});

test("Story epilogues: posted while their World Change holds, done once, then filed off the board", () => {
  const epilogue = BOARD.contracts.find(isEpilogue);
  assert.ok(epilogue, "content/job-board.json carries a World Change contract");
  const flags = new Set([epilogue.requires.worldFlag].flat());
  const day = "2027-02-01";
  const ids = (list) => list.map((entry) => (entry.contract ?? entry).id);
  assert.ok(!ids(boardFor(day, new Set(), emptyJobProgress())).includes(epilogue.id), "never without its flag");
  assert.ok(ids(boardFor(day, flags, emptyJobProgress())).includes(epilogue.id), "posted on top of the three");
  assert.equal(boardFor(day, flags, emptyJobProgress()).filter((entry) => !isEpilogue(entry)).length, 3, "the shared three are unchanged");

  const done = completeContract(emptyJobProgress(), { day, contractId: epilogue.id, client: epilogue.client, fighters: [], at: "" });
  const sameDay = postings(day, done, flags).find((posting) => posting.contract.id === epilogue.id);
  assert.equal(sameDay?.done, true, "on the day it is done it shows, done");
  assert.ok(!ids(boardFor(shiftDay(day, 1), flags, done)).includes(epilogue.id), "the next day it is filed off the board");
  assert.ok(!ids(postings(shiftDay(day, 1), done, flags)).includes(epilogue.id));
  assert.equal(contractById(epilogue.id).id, epilogue.id, "still a contract: old receipts and the verdict read it");
});

test("the drop-in folder keeps its shape: no bonus field in its schema (contracts take their tier's clause)", () => {
  const schema = read("content/additions/job-board/job-board.schema.json");
  assert.deepEqual(Object.keys(schema.properties).sort(), ["$comment", "brief", "client", "id", "opponent", "requires", "tier", "title", "twist"]);
});

test("phone length: separate Job views keep today's list short and expanding earlier filings moves focus", () => {
  const page = readFileSync(new URL("../../app/today/job-board-page.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../app/today/job-board.css", import.meta.url), "utf8");
  assert.match(page, /label: "Today".*label: "Expiring".*label: "Filed"/);
  assert.match(page, /setFocusId\(showAll \? "jobs-fold-filings" : titleIdOf\(earlier\)\);/, "unfolding moves focus to the first row it shows");
  assert.match(css, /\.jobs-fold \{[^}]*min-height: 44px;/, "a 44px touch target");
  assert.doesNotMatch(css, /green|#[0-9a-f]{3,6}\b/i, "tokens only, no green");
});

test("the clause's byHandOnly switch: on, only a bout fought by hand pays it; off, Auto's does too; never without the fee", async () => {
  const { clausePays } = await import("../../app/today/job-settle.ts");
  const base = { met: true, feePaid: true };
  assert.equal(clausePays({ ...base, byHand: false, byHandOnly: true }), false, "byHandOnly: Auto's met clause pays nothing");
  assert.equal(clausePays({ ...base, byHand: true, byHandOnly: true }), true);
  assert.equal(clausePays({ ...base, byHand: false, byHandOnly: false }), true, "the shipped rule");
  assert.equal(clausePays({ met: true, feePaid: false, byHand: true, byHandOnly: false }), false, "a rematch without the fee");
  assert.equal(clausePays({ met: false, feePaid: true, byHand: true, byHandOnly: false }), false);
});
