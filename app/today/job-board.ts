// The Job Board (content/job-board.json): three contracts every local day, one per tier (Routine, Standard,
// Hazardous), the same for everyone. Pure bookkeeping plus a small local store. Each tier deals its contracts in turn
// from its own seeded shuffle, so every contract of a tier is posted once before any repeats. An unfinished contract
// stays on the board two more days ("Posted Tue"); one open contract a day can be rerolled for the next unposted one of
// its tier. Each contract is a Quick Duel set up with an engine position; its fee is paid once per contract per posted
// day (content/packs.json earnRules.jobBoard), and clearing a day's three pays the full-board bonus. Each contract may
// carry a bonus clause (a clause from content/scoring.json, judged over the bout's event log), and a Story chapter can
// post an epilogue contract through `requires.worldFlag`: it stays up until it is done once.
import config from "../../content/job-board.json" with { type: "json" };
import contractDropIns from "#drop-ins/job-board";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { boardDay, isEpilogue, jobRotation, shiftDay } from "./job-rotation.ts";
import { completedOnDay, completeContract, writeJobProgress, type JobProgress } from "./job-progress.ts";

type Tier = keyof typeof config.tiers;
export type Twist = { opponentHp?: number; yourHp?: number; yourFocus?: number; opponentEquipment?: string[]; yourEquipment?: string[] };
/**
 * `requires: { worldFlag }`: a Story epilogue, posted by a Story Mode World Change (framework §1.3), off the shared
 * rotation. `kind: "quota"`: fought at a Quota table (app/today/quota-contract.ts). `bonus`: the id of the contract's bonus clause in content/scoring.json; absent, its tier's; null, none.
 */
export type Contract = { id: string; title: string; tier: Tier; kind?: string; client: string; opponent: string; brief: string; twist?: Twist; requires?: { worldFlag?: string | string[] }; bonus?: string | null };
export const BOARD = config;
export const RETRY_FOCUS = config.retrySupport.startingFocus;
export const BACKUP_LOSSES = config.retrySupport.teamAfterLosses;
export const BACKUP_TEAM_SIZE = config.retrySupport.teamSize;
/** The board file's contracts plus every contract dropped in content/additions/job-board/. */
const ALL_CONTRACTS = mergeById(config.contracts, contractDropIns) as Contract[];

export const tierOf = (contract: Contract) => config.tiers[contract.tier];
export { boardDay, isEpilogue, shiftDay };

/** The tiers, in board order (Routine first). */
export const TIERS = Object.keys(config.tiers) as Tier[];
export const IN_TRAY_DAYS = config.board.inTrayDays;
/** The final local calendar day on which the posting can be played. Story epilogues stay up until cleared. */
export const contractDeadline = (postedDay: string, contract: Contract) => isEpilogue(contract) || !/^\d{4}-\d{2}-\d{2}$/.test(postedDay) || !Number.isFinite(Date.parse(postedDay))
  ? null
  : shiftDay(postedDay, IN_TRAY_DAYS);

// The rotation (app/today/job-rotation.ts) over the full contracts: Home's first paint runs the same rotation over the
// postings slice (app/today/job-postings.ts), so it never downloads the briefs.
export const { contractById, rerollFor, dayBoard, boardFor, readJobs, completedOn } = jobRotation(ALL_CONTRACTS, TIERS, IN_TRAY_DAYS);

/** The Story posting stays up across midnight, while a rotating contract is a new job each time it comes back. */
export const jobLossKey = (day: string, contract: Contract) => `${isEpilogue(contract) ? "story" : day}/${contract.id}`;

/** Every one of `day`'s three contracts is done: the full-board bonus is earned. */
export const fullBoardDone = (day: string, progress: JobProgress) => { const done = completedOnDay(progress, day); return dayBoard(day, progress.rerolls).every((contract) => done.has(contract.id)); };

/** File a won contract: who did it, for whom, and whether a crew did it (an old save's). Returns the progress before and after. */
export function fileCompletion(day: string, contract: Contract, fighters: string[], dispatched = false) {
  const before = readJobs();
  const after = writeJobProgress(completeContract(before, { day, contractId: contract.id, client: contract.client, fighters, ...(dispatched ? { dispatched } : {}), at: new Date().toISOString() }));
  return { before, after };
}
