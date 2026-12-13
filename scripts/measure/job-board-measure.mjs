// How much does the Job Board pay a minute, and what full-board bonus keeps it in line? (docs/cleanup/plan.md §2.5)
//
// A seeded player opens the real board (app/today/job-board.ts) every day for DAYS days and plays every open contract
// once: today's three and the in-tray's. Each bout is paid exactly as the mat files it (engine/economy/collection.mjs
// reading content/packs.json): the match, the contract's fee, and the full-board bonus when a day's three are done.
// Only the minutes, the win rates and the bonus sizes tried are assumptions (below). The Ladder and Story rates come
// from scripts/measure/progression-measure.mjs, so the three read side by side.
//
//   node --experimental-strip-types scripts/measure/job-board-measure.mjs
import { Rng } from "../../engine/rng.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";
import { modeRates, SESSION } from "./progression-measure.mjs";
import { dayBoard, postings, shiftDay } from "../../app/today/job-board.ts";
import { completeContract, emptyJobProgress } from "../../app/today/job-progress.ts";

const DAYS = 60;
const SEEDS = [3, 7, 11, 19, 23, 31, 41, 53];
// Win rates by the tier's opponent difficulty (student, certified, master); a bout lasts SESSION.matchMinutes.
const WIN = { student: 0.75, certified: 0.55, master: 0.4 };
const DIFFICULTY = { routine: "student", standard: "certified", hazardous: "master" };
export const BONUSES = [0, 20, 40, 60, 80];

/** One seeded player's Job Board days at a full-board bonus of `bonus` Merit: Merit counted per hour, and full boards. */
export function simulateBoard(economy, { bonus, seed, days = DAYS }) {
  const rng = new Rng(seed);
  let state = economy.newCareer({ profileId: "jobs-sim", createdAt: "2027-01-01T00:00:00Z", rngSeed: seed });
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
      const before = progress;
      progress = completeContract(progress, { day, contractId: contract.id, client: contract.client, fighters: [], at: "" });
      const cleared = (record) => dayBoard(day).every((entry) => record.completions.some((done) => done.day === day && done.contractId === entry.id));
      if (!cleared(before) && cleared(progress)) {
        fullBoards += 1;
        if (bonus) state = economy.grantRewards(state, { receiptId: `full-board:${day}`, mode: "job-board", rewards: [{ kind: "merit", count: bonus }] }).state;
      }
    }
  }
  return { perHour: state.merit / (minutes / 60), fullBoardShare: fullBoards / days };
}

function main() {
  const economy = loadEconomy();
  const routine = economy.packs.earnRules.jobBoard.fees.routine.merit;
  const ladder = modeRates(economy, "ladder").counted, story = modeRates(economy, "story").counted, duel = modeRates(economy, "quick-duel", { auto: "none" }).counted;
  console.log(`Merit per hour toward the level (progression-measure): Quick Duel by hand ${duel}, Story ${story}, Ladder ${ladder}.`);
  console.log(`Job Board, ${DAYS} days, every open contract played once a day, average of ${SEEDS.length} seeds (Routine fee ${routine}):`);
  for (const bonus of BONUSES) {
    const runs = SEEDS.map((seed) => simulateBoard(economy, { bonus, seed }));
    const perHour = Math.round(runs.reduce((sum, run) => sum + run.perHour, 0) / runs.length);
    const share = runs.reduce((sum, run) => sum + run.fullBoardShare, 0) / runs.length;
    console.log(`  bonus ${String(bonus).padStart(3)}: ${perHour} Merit an hour (${Math.round((perHour / ladder) * 100)}% of the Ladder), full board on ${Math.round(share * 100)}% of days`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
