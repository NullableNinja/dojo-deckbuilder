import assert from "node:assert/strict";
import test from "node:test";
import { careerStore, economy, playableCharacters } from "../../app/career/career.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";
import { withEdition } from "../../app/play/editions.ts";
import { noteFinishedBout } from "../../app/result/finished-bouts.ts";
import { fileFinishedMatch } from "../../app/result/match-filing.ts";
import { KIND_FILERS } from "../../app/result/match-kind-filers.ts";
import { BACKUP_LOSSES, BOARD, dayBoard, postings, readJobs, RETRY_FOCUS, shiftDay } from "../../app/today/job-board.ts";
import { contractSetup } from "../../app/today/job-bout.ts";
import { FULL_BOARD_BONUS, PUNCH_PRIZE } from "../../app/today/job-pay.ts";
import { emptyJobProgress, jobsByFighter, jobsForClient, writeJobProgress } from "../../app/today/job-progress.ts";
import { openJobBoard, settleTeamBackup } from "../../app/today/job-support.ts";
import { memoryStorage } from "../fixtures/veteran-device.mjs";

const DAY = "2026-12-14";
const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");

test.afterEach(resetSaveBackends);

test("a retry deals a fresh shuffle and adds Focus to the contract's starting position", () => {
  const contract = BOARD.contracts.find(({ twist }) => twist?.yourFocus > 0);
  const fighterId = FIGHTER_CARDS.find(({ catalogId }) => catalogId !== contract.opponent).catalogId;
  const opening = contractSetup(DAY, contract, fighterId);
  const retry = contractSetup(DAY, contract, fighterId, 1);
  const laterRetry = contractSetup(DAY, contract, fighterId, 2);

  assert.equal(opening.position.seats[0].focus, contract.twist.yourFocus);
  assert.equal(new Set([opening.seed, retry.seed, laterRetry.seed]).size, 3);
  assert.deepEqual(retry, contractSetup(DAY, contract, fighterId, 1));
  assert.equal(retry.difficulty, opening.difficulty);
  assert.deepEqual(retry.position.seats[1], opening.position.seats[1]);

  const session = new EngineSession({ mode: "quick-duel", seed: retry.seed, fighters: [fighterId, contract.opponent], position: retry.position, humanSeats: [0], rulesVersion: "test", difficulty: retry.difficulty, table });
  assert.equal(session.game.players[0].focus, contract.twist.yourFocus + RETRY_FOCUS);
});

function fileLoss(setup) {
  const session = {
    over: true,
    setup: { ...setup, mode: "quick-duel", fighters: [setup.fighterId, setup.opponentId], humanSeats: [0] },
    decisions: [],
    game: { winner: 1, round: 3, events: [], players: [{ hp: 0 }, { hp: 18 }] },
    turnSplit: () => ({ autoTurns: 0, turns: 3 }),
  };
  return fileFinishedMatch(session, {
    storage: saveStorage,
    recordResult: () => null,
    recordForge: () => undefined,
    recordPersonnel: () => {},
    fileDaily: () => false,
    fileEvent: (kind, event) => KIND_FILERS[kind]?.(event),
  });
}

function completion(day, contract) {
  return { day, contractId: contract.id, client: contract.client, fighters: [], at: `${day}T12:00:00Z` };
}

test("the first retry honors a loss retained by an older version of the game", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 14, 12) });
  const storage = memoryStorage();
  setSaveBackend("local", () => storage);
  const [contract] = dayBoard(DAY);
  noteFinishedBout({ kind: "contract", id: `${DAY}/${contract.id}`, winner: 1, human: 0, seats: [{ hp: 0 }, { hp: 18 }] });

  const posting = postings(DAY, openJobBoard()).find(({ contract: item }) => item.id === contract.id);
  assert.equal(posting.losses, 1);
  assert.equal(postings(shiftDay(DAY, 1), readJobs()).find(({ contract: item }) => item.id === contract.id).losses, 1);
});

test("two finished losses unlock one guaranteed clearance for three eligible fighters", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 14, 12) });
  const storage = memoryStorage();
  setSaveBackend("local", () => storage);
  const [routine, standard, contract] = dayBoard(DAY);
  careerStore.reload();
  const owned = playableCharacters();
  const crew = [...owned].filter((id) => id !== contract.opponent).slice(0, 3);
  const locked = FIGHTER_CARDS.find(({ catalogId }) => !owned.has(catalogId) && catalogId !== contract.opponent).catalogId;
  const progress = {
    ...emptyJobProgress(),
    completions: [completion(DAY, routine), completion(DAY, standard), ...Array.from({ length: 7 }, (_, i) => completion(shiftDay(DAY, -i - 3), contract))],
  };
  writeJobProgress(progress);
  const onBoard = () => postings(DAY, readJobs()).find(({ contract: item }) => item.id === contract.id);

  const first = contractSetup(DAY, contract, crew[0]);
  const firstFiling = fileLoss(first);
  assert.deepEqual(fileLoss(first), firstFiling);
  assert.equal(onBoard().losses, 1, "the same bout filing does not count twice");
  assert.equal(settleTeamBackup(DAY, contract.id, crew), null, "one loss does not unlock the team");

  fileLoss(contractSetup(DAY, contract, crew[1], 1));
  assert.equal(onBoard().losses, BACKUP_LOSSES, "changing fighters keeps the posting's losses");
  assert.equal(settleTeamBackup(DAY, contract.id, [crew[0], crew[0], crew[1]]), null);
  assert.equal(settleTeamBackup(DAY, contract.id, crew.slice(0, 2)), null);
  assert.equal(settleTeamBackup(DAY, contract.id, [crew[0], crew[1], locked]), null);
  assert.equal(settleTeamBackup(DAY, contract.id, [crew[0], crew[1], contract.opponent]), null);
  assert.equal(readJobs().completions.length, 9);

  const before = careerStore.get().state;
  const filed = settleTeamBackup(DAY, contract.id, crew);
  assert.equal(filed?.payroll?.eligible, true);
  assert.equal(filed.payroll.merit, economy.packs.earnRules.jobBoard.fees[contract.tier].merit);
  assert.equal(filed.filledCard, 1);
  assert.equal(Boolean(filed.punch?.eligible), Object.keys(PUNCH_PRIZE).length > 0);
  assert.equal(filed.clearedBoard, true);
  assert.equal(Boolean(filed.fullBoard?.eligible), Object.keys(FULL_BOARD_BONUS).length > 0);
  assert.equal(filed.bonus, null);
  assert.equal(onBoard().done, true);

  const after = careerStore.get().state;
  assert.deepEqual(after.stats, before.stats, "a team clearance adds no played match");
  assert.deepEqual(readJobs().completions.at(-1).fighters, crew);
  assert.equal(jobsForClient(readJobs(), contract.client), jobsForClient(progress, contract.client) + 1);
  for (const id of crew) assert.equal(jobsByFighter(readJobs(), id), 1);
  assert.equal(settleTeamBackup(DAY, contract.id, crew), null);
  assert.deepEqual(careerStore.get().state, after, "a repeated clearance cannot pay twice");
});
