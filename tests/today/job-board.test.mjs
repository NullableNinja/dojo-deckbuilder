// The Job Board: a seeded board of three contracts a day, one per tier, an in-tray of two more days, one reroll a day,
// contracts that only use engine positions, a fee paid once per contract per posted day and a full-board bonus.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boardFor, contractDeadline, dayBoard, fullBoardDone, IN_TRAY_DAYS, rerollFor, shiftDay, TIERS } from "../../app/today/job-board.ts";
import { canReroll, postings } from "../../app/today/job-support.ts";
import { contractSetup, parseContractEvent } from "../../app/today/job-bout.ts";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { withoutFullPay } from "../helpers/full-pay.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const board = read("content/job-board.json");
const cards = read("app/data/cards.json").cards;
// Contracts deal the Second Printing (cut-over M12): every card a twist or a field kit names is a Second Printing card that runs.
const ids = new Set(read("content/editions/second-printing/runtime.json").cards.map((card) => card.catalogId));
const SP_RUNS = ids;
const fighters = new Set(cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId));
const day = (offset) => new Date(Date.UTC(2026, 11, 1) + offset * 86_400_000).toISOString().slice(0, 10);

test("a contract deadline follows its posting across the calendar and epilogues have no deadline", () => {
  const regular = board.contracts.find((contract) => !contract.requires);
  const epilogue = board.contracts.find((contract) => contract.requires);
  assert.equal(contractDeadline("2026-12-31", regular), "2027-01-02");
  assert.equal(contractDeadline("2026-12-31", epilogue), null);
  assert.equal(contractDeadline("missing-date", regular), null);
});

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
  assert.ok(board.contracts.some((contract) => contract.twist && Object.keys(contract.twist).length), "some contract has a twist, so its keys were checked");
});

test("each day posts three contracts, one per tier, the same for everyone", () => {
  for (let offset = 0; offset < 200; offset += 1) {
    const posted = boardFor(day(offset), new Set(), {});
    assert.deepEqual(posted.map((contract) => contract.tier), TIERS, `${day(offset)}: one per tier, routine first`);
    assert.deepEqual(boardFor(day(offset), new Set(), {}).map((contract) => contract.id), posted.map((contract) => contract.id));
  }
});

test("each tier posts every contract before any repeats, and none while it could still be in the tray", () => {
  const rotation = board.contracts.filter((contract) => !contract.requires);
  for (const tier of TIERS) {
    const pool = rotation.filter((contract) => contract.tier === tier).length;
    const seen = [];
    const fromEpoch = (offset) => new Date(Date.UTC(2026, 0, 1) + offset * 86_400_000).toISOString().slice(0, 10);
    for (let offset = 0; offset < pool * 4; offset += 1) seen.push(dayBoard(fromEpoch(offset)).find((contract) => contract.tier === tier).id);
    assert.equal(new Set(seen.slice(0, pool)).size, pool, `${tier}: the rotation's first ${pool} days post all ${pool}`);
    for (let index = IN_TRAY_DAYS; index < seen.length; index += 1) {
      const window = seen.slice(index - IN_TRAY_DAYS, index + 1);
      assert.equal(new Set(window).size, window.length, `${tier}: ${window} on the board at once`);
    }
  }
});

test("unfinished contracts stay two more days, tagged with their posting day; a fourth day drops them", () => {
  const today = "2026-12-10";
  const progress = { version: 3, completions: [] };
  const posted = postings(today, progress);
  assert.equal(posted.length, 3 * (IN_TRAY_DAYS + 1));
  assert.deepEqual([...new Set(posted.map((entry) => entry.day))], [today, shiftDay(today, -1), shiftDay(today, -2)]);
  assert.equal(new Set(posted.map((entry) => entry.contract.id)).size, posted.length, "no contract twice");
  // Yesterday's Routine done: it leaves the tray, and today's three stay whether done or not.
  const yesterday = shiftDay(today, -1);
  const routine = dayBoard(yesterday)[0];
  const done = { version: 3, completions: [{ day: yesterday, contractId: routine.id, client: routine.client, fighters: [], at: "" }] };
  assert.ok(!postings(today, done).some((entry) => entry.day === yesterday && entry.contract.id === routine.id));
  assert.ok(!postings(today, progress).some((entry) => entry.day === shiftDay(today, -3)), "a fourth day drops the oldest");
});

test("one reroll a day swaps an open contract for the next unposted one of its tier, kept in progress", () => {
  const today = "2026-12-10";
  const [routine] = dayBoard(today);
  const swapIn = rerollFor(today, routine.id);
  assert.equal(swapIn.tier, routine.tier);
  const near = [-2, -1, 0, 1, 2].map((offset) => dayBoard(shiftDay(today, offset))[0].id);
  assert.ok(!near.includes(swapIn.id), "never one posted nearby");
  const empty = { version: 3, completions: [] };
  assert.equal(canReroll(today, empty, routine.id), true);
  const rerolled = { ...empty, rerolls: { [today]: routine.id } };
  assert.deepEqual(dayBoard(today, rerolled.rerolls).map((contract) => contract.id), [swapIn.id, ...dayBoard(today).slice(1).map((contract) => contract.id)]);
  assert.equal(canReroll(today, rerolled, dayBoard(today)[1].id), false, "one a day");
  const doneProgress = { ...empty, completions: [{ day: today, contractId: routine.id, client: routine.client, fighters: [], at: "" }] };
  assert.equal(canReroll(today, doneProgress, routine.id), false, "only an open contract");
  assert.equal(canReroll(today, empty, dayBoard(shiftDay(today, -1))[0].id), false, "only today's");
});

test("the full board is the day's three, after its reroll", () => {
  const today = "2026-12-10";
  const rerolls = { [today]: dayBoard(today)[2].id };
  const three = dayBoard(today, rerolls);
  const completions = three.map((contract) => ({ day: today, contractId: contract.id, client: contract.client, fighters: [], at: "" }));
  assert.equal(fullBoardDone(today, { version: 3, completions: completions.slice(0, 2), rerolls }), false);
  assert.equal(fullBoardDone(today, { version: 3, completions, rerolls }), true);
  assert.equal(fullBoardDone(today, { version: 3, completions }), false, "the swapped-out contract is not the board");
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

// The fee's split on Auto's everyday rate (the base earn rules); the Job Board always pays Auto in full (the next test).
test("with feeFollowsAuto on, the fee follows the bout's control: a mostly-Auto bout's fee counts only its hand-played share", () => {
  const live = read("content/packs.json");
  const packs = withoutFullPay({ ...live, earnRules: { ...live.earnRules, jobBoard: { ...live.earnRules.jobBoard, feeFollowsAuto: true } } });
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
  // Half the turns by hand, the rest on Auto watched at 2x: the hand-played share counts in full, the watched share at its weight.
  const half = economy.applyJobBoard(state, { day: "2026-12-05", contractId: "job-10", tier: "hazardous", control: { turns: 10, autoTurns: 5, watchedSpeeds: { 2: 5 } } }).payroll;
  const halfRate = allAutoMeritShare + (1 - allAutoMeritShare) * 0.5;
  const handShare = 0.5 / halfRate, watchedShare = (allAutoMeritShare * 0.5) / halfRate;
  assert.equal(half.merit, Math.round(fee.merit * halfRate));
  assert.equal(half.counted, Math.round(half.merit * (handShare * weights.hand + watchedShare * packs.earnRules.clearance.watchedBySpeed["2"]) / (handShare + watchedShare)));
  assert.ok(half.counted < half.merit);
  assert.equal(auto.meritOnly, auto.merit - auto.counted, "the rest is the player's as Merit only");
});

test("the live fee pays Auto in full (the Job Board is bounded by its content): skipped, no Stub, and charged to the Timesheet", () => {
  const packs = read("content/packs.json");
  assert.equal(packs.earnRules.jobBoard.feeFollowsAuto, true, "lead review of PR #106");
  const economy = loadEconomy({ packs, stamps: null });
  const state = economy.newCareer({ profileId: "jobs", createdAt: "2026-12-05T09:00:00Z", rngSeed: 3 });
  const pay = (control, from = state) => economy.applyJobBoard(from, { day: "2026-12-05", contractId: "job-10", tier: "hazardous", ...(control ? { control } : {}) });
  const hand = pay(null).payroll, watched = pay({ turns: 10, autoTurns: 10 }).payroll, skipped = pay({ turns: 10, autoTurns: 10, unwatchedTurns: 10 });
  assert.deepEqual([watched.merit, skipped.payroll.merit], [hand.merit, hand.merit], "the same fee, watched or skipped");
  assert.equal(watched.counted, hand.counted, "and watched, the same level credit");
  assert.ok(skipped.payroll.counted < hand.counted / 2, "skipped, its level credit counts the time it took (lead's option B)");
  assert.ok(hand.stubs > 0 && watched.stubs === hand.stubs && skipped.payroll.stubs === 0, "the Stub needs the turns played or watched");
  const timesheet = skipped.payroll.lines.find((line) => line.id === "timesheet");
  assert.deepEqual([timesheet?.source, timesheet?.charged], ["unwatched", skipped.payroll.merit], "the unwatched fee is charged to the Timesheet");
  assert.equal(skipped.state.timesheet.bySource.unwatched, skipped.payroll.merit);
  assert.ok(!watched.lines.some((line) => line.id === "timesheet"), "watched Auto is never charged");
  // A full unwatched room pays the fee nothing; a second filing never charges the room again.
  const room = economy.timesheet(state, "2026-12-05", "unwatched").allowance;
  const full = { ...state, timesheet: { day: "2026-12-05", used: room, carried: 0, bySource: { unwatched: room } } };
  assert.equal(pay({ turns: 10, autoTurns: 10, unwatchedTurns: 10 }, full).payroll.merit, 0);
  const again = pay({ turns: 10, autoTurns: 10, unwatchedTurns: 10 }, skipped.state);
  assert.equal(again.payroll.reason, "already-paid");
  assert.equal(again.state.timesheet.bySource.unwatched, skipped.payroll.merit);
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
import { twistLines } from "../../app/today/job-bout.ts";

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
  assert.match(source("app/today/job-board-page.tsx"), /Hand the bout to Auto on the mat\./);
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

import { rerollContract } from "../../app/today/job-progress.ts";
import { BONUS_CLAUSE_PAY, FULL_BOARD_BONUS, grantOf, grantWords, PUNCH_PRIZE } from "../../app/today/job-pay.ts";

test("save: a version 3 record from before rerolls loads unchanged; rerolls are kept, checked and pruned", () => {
  const completions = [{ day: "2026-12-05", contractId: "job-01", client: "DDB-CHR-CORE-001", fighters: ["DDB-CHR-CORE-020"], at: "2026-12-05T10:00:00Z" }];
  assert.deepEqual(parseJobProgress({ version: 3, completions }), { version: 3, completions }, "no rerolls key added");
  const stored = { version: 3, completions, rerolls: { "2026-12-05": "job-07", "not-a-day": "job-01", "2026-12-06": 4 } };
  assert.deepEqual(parseJobProgress(stored).rerolls, { "2026-12-05": "job-07" });
  let progress = parseJobProgress(stored);
  progress = rerollContract(progress, "2026-12-08", "job-02", "2026-12-06");
  assert.deepEqual(progress.rerolls, { "2026-12-08": "job-02" }, "only days still on the board keep theirs");
  assert.equal(rerollContract(progress, "2026-12-08", "job-03"), progress, "one a day");
  assert.deepEqual(progress.completions, completions, "completions untouched");
});

test("pay: the full-board bonus and the punch prize are read from the idea pay rules (earn-rules.mjs)", () => {
  const earn = read("content/packs.json").earnRules;
  const rule = (id) => earn.ideas.rules.find((entry) => entry.id === id);
  const full = rule("job-board-full-board");
  assert.deepEqual(FULL_BOARD_BONUS, full.enabled ? full.grants : {});
  const punch = rule("job-board-punch-card");
  assert.deepEqual(PUNCH_PRIZE, grantOf(punch.enabled ? punch.grants : earn.jobBoard.punchCard));
  assert.deepEqual(grantOf(0), {});
  assert.deepEqual(grantOf(40), { merit: 40 });
  assert.deepEqual(grantOf({ "foil-sheet": 1, label: "x" }), { "foil-sheet": 1 });
  assert.equal(grantWords({ "foil-sheet": 1 }), "a Foil Sheet");
  assert.equal(grantWords({ merit: 40 }), "40 Merit");
  assert.ok(Object.keys(PUNCH_PRIZE).length, "the punch card pays something");
  // A Foil Sheet granted as event rewards reaches the wallet, once.
  const economy = loadEconomy({ packs: read("content/packs.json"), stamps: null });
  const state = economy.newCareer({ profileId: "jobs", createdAt: "2026-12-05T09:00:00Z", rngSeed: 3 });
  const paid = economy.grantRewards(state, { receiptId: "punch-card:1", mode: "job-board", rewards: [{ kind: "foil-sheet", count: 1 }] });
  assert.equal(paid.state.wallet["foil-sheet"] ?? 0, (state.wallet["foil-sheet"] ?? 0) + 1);
  assert.equal(economy.grantRewards(paid.state, { receiptId: "punch-card:1", mode: "job-board", rewards: [{ kind: "foil-sheet", count: 1 }] }).payroll.eligible, false);
});

import { simulateBoard } from "../../scripts/measure/job-board-measure.mjs";

test("sim: the Job Board's pay is seeded, and on a new career its full-board ticket and bonus clause add no Merit (lane 34 guard)", () => {
  const economy = loadEconomy({ packs: read("content/packs.json"), stamps: null });
  const off = simulateBoard(economy, { bonus: 0, seed: 7, days: 20 });
  assert.deepEqual(simulateBoard(economy, { bonus: 0, seed: 7, days: 20 }), off, "same seed, same pay");
  const rates = { routine: { rate: 0.5 }, standard: { rate: 0.5 }, hazardous: { rate: 0.5 } };
  const shipped = simulateBoard(economy, { seed: 7, days: 20, fullBoardGrant: FULL_BOARD_BONUS, clauseGrant: BONUS_CLAUSE_PAY, passRates: rates });
  assert.equal(shipped.perHour, off.perHour, `the shipped bonuses pay no Merit: ${Math.round(off.perHour)} -> ${Math.round(shipped.perHour)} an hour`);
  assert.ok(shipped.stubsPerHour > 0, "the clause pays Ticket Stubs; the full board pays a Booster Ticket, which is Merit only once the collection is complete");
  const merit = simulateBoard(economy, { bonus: 20, seed: 7, days: 20 });
  assert.ok(merit.perHour > off.perHour, "a Merit full-board bonus would raise the rate");
});
