// The Job Board: a seeded, rotating board of 3-5 contracts a day, contracts that only use engine positions, and a fee
// paid once per contract per day.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boardFor, contractSetup, parseContractEvent } from "../../app/today/job-board.ts";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const board = read("content/job-board.json");
const cards = read("app/data/cards.json").cards;
// Contracts deal the Second Printing (cut-over M12): every card a twist or a field kit names is a Second Printing card that runs.
const ids = new Set(read("content/editions/second-printing/runtime.json").cards.map((card) => card.catalogId));
const SP_RUNS = ids;
const fighters = new Set(cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId));
const day = (offset) => new Date(Date.UTC(2026, 11, 1) + offset * 86_400_000).toISOString().slice(0, 10);

test("every contract names real fighters and cards, and a known tier", () => {
  const seen = new Set();
  for (const contract of board.contracts) {
    assert.ok(!seen.has(contract.id), `${contract.id} is unique`); seen.add(contract.id);
    assert.ok(fighters.has(contract.client) && fighters.has(contract.opponent), `${contract.id} fighters`);
    assert.notEqual(contract.client, contract.opponent, contract.id);
    assert.ok(board.tiers[contract.tier], `${contract.id} tier`);
    assert.ok(contract.brief.trim() && contract.title.trim(), `${contract.id} text`);
    for (const id of [...(contract.twist?.opponentEquipment ?? []), ...(contract.twist?.yourEquipment ?? [])]) assert.ok(ids.has(id), `${contract.id}: ${id}`);
    for (const key of Object.keys(contract.twist ?? {})) assert.ok(["opponentHp", "yourHp", "yourFocus", "opponentEquipment", "yourEquipment"].includes(key), `${contract.id}: twist ${key}`);
  }
});

test("each day posts 3 to 5 distinct contracts, the same for everyone", () => {
  for (let offset = 0; offset < 200; offset += 1) {
    const posted = boardFor(day(offset));
    assert.ok(posted.length >= 3 && posted.length <= 5, `${day(offset)}: ${posted.length}`);
    assert.equal(new Set(posted.map((contract) => contract.id)).size, posted.length);
    assert.deepEqual(boardFor(day(offset)).map((contract) => contract.id), posted.map((contract) => contract.id));
  }
});

test("every contract is posted before any repeats, and none two days running", () => {
  const firstSeen = new Map();
  let previous = new Set();
  let day0 = 0;
  // The daily rotation: every contract but those a Story Mode World Change posts (requires.worldFlag), which are
  // posted for that player only and never enter the shared shuffle (tests/story/story-world.test.mjs).
  const rotation = board.contracts.filter((contract) => !contract.requires);
  for (let offset = 0; firstSeen.size < rotation.length && offset < 400; offset += 1) {
    const posted = boardFor(day(offset)).map((contract) => contract.id);
    for (const id of posted) { assert.ok(!previous.has(id), `${id} two days running`); if (!firstSeen.has(id)) firstSeen.set(id, offset); }
    previous = new Set(posted);
    day0 = offset;
  }
  assert.ok(day0 < 20, `all 50 posted within ${day0 + 1} days`);
});

test("a contract's bout is a seeded Quick Duel with its twist as an engine position", () => {
  const contract = board.contracts.find((entry) => entry.twist?.opponentHp && entry.twist?.opponentEquipment);
  const setup = contractSetup("2026-12-05", contract, "DDB-CHR-CORE-033" === contract.opponent ? "DDB-CHR-CORE-001" : "DDB-CHR-CORE-033");
  assert.equal(setup.opponentId, contract.opponent);
  assert.equal(setup.difficulty, board.tiers[contract.tier].difficulty);
  assert.deepEqual(setup.position.seats[1], { maxHp: contract.twist.opponentHp, hp: contract.twist.opponentHp, equipment: contract.twist.opponentEquipment });
  assert.equal(setup.seed, contractSetup("2026-12-05", contract, "DDB-CHR-CORE-002").seed, "the seed belongs to the day and contract");
  assert.deepEqual(parseContractEvent(setup.event.id), { day: "2026-12-05", contract });
});

test("a won contract pays its tier's fee once per contract per day", () => {
  const economy = loadEconomy({ packs: read("content/packs.json"), stamps: null });
  let state = economy.newCareer({ profileId: "jobs", createdAt: "2026-12-05T09:00:00Z", rngSeed: 3 });
  const first = economy.applyJobBoard(state, { day: "2026-12-05", contractId: "job-10", tier: "hazardous" });
  assert.equal(first.payroll.eligible, true);
  assert.equal(first.payroll.merit, read("content/packs.json").earnRules.jobBoard.fees.hazardous.merit);
  assert.equal(first.state.merit, state.merit + first.payroll.merit);
  state = first.state;
  const again = economy.applyJobBoard(state, { day: "2026-12-05", contractId: "job-10", tier: "hazardous" });
  assert.equal(again.payroll.eligible, false);
  assert.equal(again.payroll.reason, "already-paid");
  assert.equal(economy.applyJobBoard(state, { day: "2026-12-06", contractId: "job-10", tier: "hazardous" }).payroll.eligible, true, "a new day pays again");
});

import { completeContract, emptyJobProgress, jobsByFighter, jobsForClient, parseJobProgress, tallyJobs, trusts } from "../../app/today/job-progress.ts";
import { recordOpen } from "../../app/career/living-dojo.ts";

test("progress: a contract counts once a day; ten fill a punch card; three jobs earn a client's trust", () => {
  let progress = emptyJobProgress();
  const job = (day, contractId, client, fighter) => { progress = completeContract(progress, { day, contractId, client, fighters: [fighter], at: `${day}T10:00:00Z` }); };
  job("2026-12-05", "job-01", "DDB-CHR-CORE-001", "DDB-CHR-CORE-020");
  job("2026-12-05", "job-01", "DDB-CHR-CORE-001", "DDB-CHR-CORE-020");
  assert.equal(tallyJobs(progress).won, 1, "the same contract the same day counts once");
  job("2026-12-06", "job-01", "DDB-CHR-CORE-001", "DDB-CHR-CORE-020");
  job("2026-12-06", "job-25", "DDB-CHR-CORE-001", "DDB-CHR-CORE-021");
  assert.equal(trusts(progress, "DDB-CHR-CORE-001"), true);
  assert.equal(jobsForClient(progress, "DDB-CHR-CORE-001"), 3);
  assert.equal(jobsByFighter(progress, "DDB-CHR-CORE-020"), 2);
  for (let index = 2; index <= 8; index += 1) job("2026-12-07", `job-${String(index).padStart(2, "0")}`, "DDB-CHR-CORE-002", "DDB-CHR-CORE-020");
  assert.deepEqual(tallyJobs(progress), { won: 10, punches: 0, cardsFilled: 1, ledger: 9 });
});

test("progress: version 1 saves (contract IDs by day) are read with each contract's client", () => {
  const progress = parseJobProgress({ "2026-12-05": ["job-01", "job-02"] }, (id) => `client-of-${id}`);
  assert.equal(progress.completions.length, 2);
  assert.equal(progress.completions[0].client, "client-of-job-01");
  assert.deepEqual(parseJobProgress("garbage"), emptyJobProgress());
});

test("trust opens a fighter's confidential record, never the highly classified one", () => {
  const facts = { completed: () => false, mastered: () => false, trusted: (id) => id === "F" };
  assert.equal(recordOpen({ classification: "confidential", unlock: { kind: "campaign_completed", fighterId: "F" } }, "F", facts), true);
  assert.equal(recordOpen({ classification: "highly_classified", unlock: { kind: "fighter_mastered", fighterId: "F" } }, "F", facts), false);
  assert.equal(recordOpen({ classification: "confidential", unlock: { kind: "campaign_completed", fighterId: "G" } }, "G", facts), false);
});

test("the fee follows the bout's control: a mostly-Auto bout's fee counts only its hand-played share toward Clearance", () => {
  const packs = read("content/packs.json");
  const economy = loadEconomy({ packs, stamps: null });
  const state = economy.newCareer({ profileId: "jobs", createdAt: "2026-12-05T09:00:00Z", rngSeed: 3 });
  const fee = packs.earnRules.jobBoard.fees.hazardous;
  const { allAutoMeritShare } = packs.earnRules.autoPlay;
  const weights = packs.earnRules.clearance.weights;
  const byHand = economy.applyJobBoard(state, { day: "2026-12-05", contractId: "job-10", tier: "hazardous" }).payroll;
  assert.equal(byHand.merit, fee.merit);
  assert.equal(byHand.counted, fee.merit, "a bout played by hand: the whole fee counts");
  assert.equal(byHand.stubs, fee["ticket-stub"]);
  // Nine of ten turns handed to Auto and finished unwatched.
  const control = { turns: 10, autoTurns: 9, unwatchedTurns: 9 };
  const auto = economy.applyJobBoard(state, { day: "2026-12-05", contractId: "job-10", tier: "hazardous", control }).payroll;
  const rate = allAutoMeritShare + (1 - allAutoMeritShare) * 0.1;
  assert.equal(auto.merit, Math.round(fee.merit * rate), "paid at the bout's Auto share");
  assert.equal(auto.stubs, 0, "Stubs need ticketsNeedSelfShare of the turns played yourself");
  // Fewer than handOffFullCreditShare of the turns by hand, finished unwatched: a hand-off, so it all counts as unwatched.
  assert.equal(auto.counted, Math.round(auto.merit * weights.unwatched), `a hand-off counts at the unwatched weight (${auto.counted} of ${auto.merit})`);
  // Half the turns by hand, the rest on Auto watched at 1x: the hand-played share counts in full, the watched share at its weight.
  const half = economy.applyJobBoard(state, { day: "2026-12-05", contractId: "job-10", tier: "hazardous", control: { turns: 10, autoTurns: 5 } }).payroll;
  const halfRate = allAutoMeritShare + (1 - allAutoMeritShare) * 0.5;
  const handShare = 0.5 / halfRate, watchedShare = (allAutoMeritShare * 0.5) / halfRate;
  assert.equal(half.merit, Math.round(fee.merit * halfRate));
  assert.equal(half.counted, Math.round(half.merit * (handShare * weights.hand + watchedShare * packs.earnRules.clearance.watchedBySpeed["1"]) / (handShare + watchedShare)));
  assert.ok(half.counted < half.merit);
  assert.equal(auto.meritOnly, auto.merit - auto.counted, "the rest is the player's as Merit only");
});

test("a filled punch card pays once", () => {
  const packs = read("content/packs.json");
  const economy = loadEconomy({ packs, stamps: null });
  const state = economy.newCareer({ profileId: "jobs", createdAt: "2026-12-05T09:00:00Z", rngSeed: 3 });
  const punch = economy.applyPunchCard(state, { card: 1 });
  assert.equal(punch.payroll.eligible, true);
  assert.equal(punch.state.wallet["booster-ticket"] ?? 0, (state.wallet["booster-ticket"] ?? 0) + packs.earnRules.jobBoard.punchCard["booster-ticket"]);
  assert.equal(economy.applyPunchCard(punch.state, { card: 1 }).payroll.eligible, false);
});

import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { jobCardName } from "../../app/today/job-cards.ts";
import { twistLines } from "../../app/today/job-board.ts";

test("every contract deals the Second Printing: its twist's Equipment is dealt, and the card names come from the Second Printing", () => {
  const spNames = new Map(read("content/editions/second-printing/runtime.json").cards.map((card) => [card.catalogId, card.name]));
  for (const contract of board.contracts) {
    const setup = contractSetup("2026-12-05", contract, contract.client === "DDB-CHR-CORE-001" ? "DDB-CHR-CORE-002" : "DDB-CHR-CORE-001");
    const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], position: setup.position, humanSeats: [], rulesVersion: "test", difficulty: setup.difficulty, table: withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing") });
    assert.equal(session.game.constructor.name, "SecondPrintingGame", contract.id);
    for (const id of [...(contract.twist?.opponentEquipment ?? []), ...(contract.twist?.yourEquipment ?? [])]) {
      assert.equal(jobCardName(id), spNames.get(id), `${contract.id}: ${id} is named from the Second Printing`);
      assert.ok(session.game.players.some((player) => player.equipment.some((card) => card.catalogId === id)), `${contract.id}: ${id} is in play`);
    }
    assert.ok(twistLines(contract, jobCardName).every((line) => !line.includes("DDB-")), `${contract.id}: every twist card has a name`);
  }
});

test("Dispatch is retired: no crew code, data or copy is left behind", () => {
  const packs = read("content/packs.json");
  assert.equal(packs.earnRules.jobBoard.dispatchShare, undefined);
  assert.equal(read("content/packs.schema.json").properties?.earnRules ? JSON.stringify(read("content/packs.schema.json")).includes("dispatchShare") : false, false);
  for (const tier of Object.values(board.tiers)) assert.equal(tier.dispatchMinutes, undefined);
  assert.equal(read("content/edition-policy.json").activities?.dispatch, undefined);
  const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  for (const path of ["app/play/play-setup.tsx", "app/today/today-checklist.tsx", "app/today/job-board-page.tsx", "app/today/job-cards.ts"]) assert.doesNotMatch(source(path), /job-dispatch|awayFighters|KIT_SERIES/, path);
  assert.match(source("app/today/job-board-page.tsx"), /Busy\? Hand the bout to Auto on the mat\./);
});

test("one settle path: the verdict shows what the mat filed and never pays itself", () => {
  const verdict = readFileSync(new URL("../../app/today/job-verdict.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(verdict, /settleContract/);
});

import { localDay, localDayNumber, untilLocalMidnight } from "../../app/today/local-day.ts";
import { boardDay } from "../../app/today/job-board.ts";
test("one today for every daily: the Job Board and the Daily Bout share the player's local day", () => {
  const evening = new Date(2026, 11, 5, 23, 30);
  assert.equal(boardDay(evening), "2026-12-05");
  assert.equal(localDay(evening), "2026-12-05");
  assert.equal(localDayNumber(evening.getTime()), Math.round(Date.UTC(2026, 11, 5) / 86_400_000), "the Daily Bout's day number is the same calendar date");
  assert.equal(untilLocalMidnight(evening.getTime()), 30 * 60_000);
});
