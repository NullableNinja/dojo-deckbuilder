// How much does the Job Board pay a minute, and what full-board bonus keeps it in line? (docs/cleanup/plan.md §2.5)
//
// A seeded player opens the real board (app/today/job-board.ts) every day for DAYS days and plays every open contract
// once: today's three and the in-tray's. Each bout is paid exactly as the mat files it (engine/economy/collection.mjs
// reading content/packs.json): the match, the contract's fee, the bonus clause when a won bout meets it, and the
// full-board bonus when a day's three are done. Each tier's clause pass rate (among wins) is measured on seeded engine
// bouts judged by engine/scoring.mjs, exactly as the mat judges them. Only the minutes, the win rates and the bonus
// sizes tried are assumptions (below); every win is counted as played by hand, so the clause pay is an upper bound.
// The Ladder and Story rates come from scripts/measure/progression-measure.mjs, so the three read side by side.
//
//   node --experimental-strip-types scripts/measure/job-board-measure.mjs
import { Rng } from "../../engine/rng.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";
import { modeRates, SESSION, startingCareer } from "./progression-measure.mjs";
import { dayBoard, shiftDay, TIERS } from "../../app/today/job-board.ts";
import { postings } from "../../app/today/job-support.ts";
import { bonusClauseOf } from "../../app/today/job-bout.ts";
import { BONUS_CLAUSE_PAY, FULL_BOARD_BONUS } from "../../app/today/job-pay.ts";
import { judgeClause } from "../../engine/scoring.mjs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { completeContract, emptyJobProgress } from "../../app/today/job-progress.ts";

/**
 * The most the Job Board may pay an hour, as a share of the Ladder's rate. Owner, Dec 17: fees in steps of 50 (Routine
 * raised). Three contracts a day bound the board, so a small premium over the Ladder for those minutes is allowed.
 */
export const JOB_BOARD_PREMIUM = 1.1;
const DAYS = 60;
const SEEDS = [3, 7, 11, 19, 23, 31, 41, 53];
// Win rates by the tier's opponent difficulty (student, certified, master); a bout lasts SESSION.matchMinutes.
const WIN = { student: 0.75, certified: 0.55, master: 0.4 };
const DIFFICULTY = { routine: "student", standard: "certified", hazardous: "master" };
export const BONUSES = [0, 20, 40, 60, 80];
const CLAUSE_BOUTS = 300;

/** Each tier's default clause and the share of seeded engine wins that meet it (both seats, CLAUSE_BOUTS bouts). */
export async function clausePassRates(bouts = CLAUSE_BOUTS) {
  const data = await loadSecondPrintingGameData({ starters: "canonical" });
  const records = Array.from({ length: bouts }, (_, index) => new SecondPrintingGame(data, { seed: index + 1 }).run());
  return Object.fromEntries(TIERS.map((tier) => {
    const clause = bonusClauseOf({ tier });
    if (!clause) return [tier, { clause: null, rate: 0 }];
    const wins = records.flatMap((record) => [0, 1].filter((seat) => record.winner === seat).map((seat) => judgeClause(clause, record, seat).passed));
    return [tier, { clause: clause.id, rate: wins.filter(Boolean).length / Math.max(1, wins.length) }];
  }));
}

const rewardsOf = (grant) => Object.entries(grant).map(([kind, count]) => ({ kind, count }));

/**
 * One seeded player's Job Board days. A full board pays `bonus` Merit (a sweep) or `fullBoardGrant`; a won bout meets
 * its tier's clause at the tier's pass rate (`passRates`) and is then paid `clauseGrant`. Returns Merit counted per
 * hour, the Ticket Stubs the clause and the full board pay an hour (three make a Booster Ticket), and the share of days with a full board.
 * `collection: "complete"` starts from a career that owns every booster card, so each Booster Ticket (the full-board
 * prize included) turns into Merit as it lands.
 */
export function simulateBoard(economy, { bonus = 0, seed, days = DAYS, fullBoardGrant = {}, clauseGrant = {}, passRates = {}, collection = "fresh" }) {
  const rng = new Rng(seed);
  const clauseRng = new Rng(seed + 1_000_003);
  let stubs = 0;
  const pay = (receiptId, grant) => { stubs += grant["ticket-stub"] ?? 0; state = economy.grantRewards(state, { receiptId, mode: "job-board", rewards: rewardsOf(grant) }).state; };
  let state = startingCareer(economy, { profileId: "jobs-sim", rngSeed: seed, collection });
  const startMerit = state.merit;
  let progress = emptyJobProgress();
  let minutes = 0, serial = 0, fullBoards = 0;
  const start = "2027-01-04";
  for (let offset = 0; offset < days; offset += 1) {
    const today = shiftDay(start, offset);
    for (const { day, contract } of postings(today, progress).filter((posting) => !posting.done)) {
      const difficulty = DIFFICULTY[contract.tier];
      const won = rng.next() < WIN[difficulty];
      serial += 1;
      minutes += SESSION.matchMinutes;
      state = economy.applyMatchResult(state, { matchId: `job-${serial}`, mode: "quick-duel", table: "vs-bots", result: won ? "win" : "loss", rounds: 7, difficulty, promotions: SESSION.promotions, opponents: 1, day: today, at: null, event: "contract" }).state;
      if (!won) continue;
      state = economy.applyJobBoard(state, { day, contractId: contract.id, tier: contract.tier }).state;
      if (clauseRng.next() < (passRates[contract.tier]?.rate ?? 0) && Object.keys(clauseGrant).length) pay(`job-bonus:${day}:${contract.id}`, clauseGrant);
      const before = progress;
      progress = completeContract(progress, { day, contractId: contract.id, client: contract.client, fighters: [], at: "" });
      const cleared = (record) => dayBoard(day).every((entry) => record.completions.some((done) => done.day === day && done.contractId === entry.id));
      if (!cleared(before) && cleared(progress)) {
        fullBoards += 1;
        const grant = bonus ? { merit: bonus } : fullBoardGrant;
        if (Object.keys(grant).length) pay(`full-board:${day}`, grant);
      }
    }
  }
  const hours = minutes / 60;
  return { perHour: (state.merit - startMerit) / hours, stubsPerHour: stubs / hours, fullBoardShare: fullBoards / days };
}

const average = (runs, key) => runs.reduce((sum, run) => sum + run[key], 0) / runs.length;

/**
 * The shipped board's Merit an hour against the Ladder's, for a new career and for one with a complete collection
 * (where the full-board Booster Ticket, like every ticket, pays Merit). `passRates` defaults to every win meeting
 * its clause, an upper bound. The guard: each ratio stays at or under JOB_BOARD_PREMIUM.
 */
export function shippedPremium(economy, { seeds = SEEDS, days = DAYS, passRates = { routine: { rate: 1 }, standard: { rate: 1 }, hazardous: { rate: 1 } } } = {}) {
  return Object.fromEntries(["fresh", "complete"].map((collection) => {
    const runs = seeds.map((seed) => simulateBoard(economy, { seed, days, passRates, collection, fullBoardGrant: FULL_BOARD_BONUS, clauseGrant: BONUS_CLAUSE_PAY }));
    const board = Math.round(average(runs, "perHour"));
    const ladder = modeRates(economy, "ladder", { collection }).counted;
    return [collection, { board, ladder, ratio: board / ladder }];
  }));
}

async function main() {
  const economy = loadEconomy();
  const routine = economy.packs.earnRules.jobBoard.fees.routine.merit;
  const ladder = modeRates(economy, "ladder").counted, story = modeRates(economy, "story").counted, duel = modeRates(economy, "quick-duel", { auto: "none" }).counted;
  const passRates = await clausePassRates();
  const words = (grant) => Object.entries(grant).map(([kind, count]) => `${count} ${kind}`).join(" + ") || "nothing";
  console.log(`Merit per hour toward the level (progression-measure): Quick Duel by hand ${duel}, Story ${story}, Ladder ${ladder}.`);
  console.log(`Bonus clause pass rates among seeded engine wins: ${TIERS.map((tier) => `${tier} ${passRates[tier].clause} ${Math.round(passRates[tier].rate * 100)}%`).join(", ")}.`);
  console.log(`Job Board, ${DAYS} days, every open contract played once a day, average of ${SEEDS.length} seeds (Routine fee ${routine}):`);
  const line = (label, options) => {
    const runs = SEEDS.map((seed) => simulateBoard(economy, { seed, passRates, ...options }));
    const perHour = Math.round(average(runs, "perHour"));
    console.log(`  ${label}: ${perHour} Merit an hour (${Math.round((perHour / ladder) * 100)}% of the Ladder), ${average(runs, "stubsPerHour").toFixed(1)} bonus Ticket Stubs an hour, full board on ${Math.round(average(runs, "fullBoardShare") * 100)}% of days`);
    return perHour;
  };
  for (const bonus of BONUSES) line(`full board ${String(bonus).padStart(3)}, no clause`, { bonus });
  line(`shipped (content/packs.json): full board ${words(FULL_BOARD_BONUS)}, clause ${words(BONUS_CLAUSE_PAY)}`, { fullBoardGrant: FULL_BOARD_BONUS, clauseGrant: BONUS_CLAUSE_PAY });
  const premium = shippedPremium(economy, { passRates });
  for (const [collection, { board, ladder: rate, ratio }] of Object.entries(premium)) {
    const verdict = ratio <= JOB_BOARD_PREMIUM ? "within" : "WARNING: over";
    console.log(`  ${collection} collection, shipped: board ${board} against the Ladder's ${rate} Merit an hour (${Math.round(ratio * 100)}%), ${verdict} the ${Math.round(JOB_BOARD_PREMIUM * 100)}% ceiling`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
