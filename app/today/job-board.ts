// The Job Board (content/job-board.json): a fresh set of contracts every local day, the same for everyone. Pure
// bookkeeping plus a small local store. Each day posts 3–5 contracts, taken in turn from a seeded shuffle of the whole
// list, so every contract is posted once before any repeats. Each contract is a Quick Duel set up with an engine
// position; its fee is paid once per contract per day (content/packs.json earnRules.jobBoard).
import config from "../../content/job-board.json" with { type: "json" };
import contractDropIns from "#drop-ins/job-board";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { Rng } from "../../engine/rng.mjs";
import { worldAllows } from "../../engine/world-flags.mjs";
import { completedOnDay, completeContract, readJobProgress, writeJobProgress } from "./job-progress.ts";

type Tier = keyof typeof config.tiers;
export type Twist = { opponentHp?: number; yourHp?: number; yourFocus?: number; opponentEquipment?: string[]; yourEquipment?: string[] };
/** `requires: { worldFlag }`: a contract a Story Mode World Change posts (framework §1.3), off the shared rotation. */
export type Contract = { id: string; title: string; tier: Tier; client: string; opponent: string; brief: string; twist?: Twist; requires?: { worldFlag?: string | string[] } };
export const BOARD = config;
/** The board file's contracts plus every contract dropped in content/additions/job-board/. */
const ALL_CONTRACTS = mergeById(config.contracts, contractDropIns) as Contract[];
// The shared rotation never includes a World Change's contract, so every player's daily board stays the same; a
// contract the story has opened is posted every day on top of it, for this player only.
const CONTRACTS = ALL_CONTRACTS.filter((contract) => !contract.requires);
const WORLD_CONTRACTS = ALL_CONTRACTS.filter((contract) => contract.requires);
const BY_ID = new Map(ALL_CONTRACTS.map((contract) => [contract.id, contract]));
// Day 0 of the rotation. Changing it reshuffles every board, so it stays fixed.
const EPOCH = Date.UTC(2026, 0, 1);
const DAY_MS = 86_400_000;

export const contractById = (id: string) => BY_ID.get(id);
export const tierOf = (contract: Contract) => config.tiers[contract.tier];

/** "2026-12-05" for a local date. */
export const boardDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dayIndex = (day: string) => { const [year, month, date] = day.split("-").map(Number); return Math.round((Date.UTC(year, month - 1, date) - EPOCH) / DAY_MS); };

/** FNV-1a: a stable seed from text. */
function seedOf(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0) || 1;
}
const rngFor = (text: string) => { const rng = new Rng(seedOf(text)); for (let warm = 0; warm < 3; warm += 1) rng.next(); return rng; };

/** How many contracts a day posts: between the configured min and max, seeded by the day. */
function postedOn(index: number) {
  const { min, max } = config.postedPerDay;
  return min + Math.floor(rngFor(`job-board:count:${index}`).next() * (max - min + 1));
}

const SPACING = 4 * BOARD.postedPerDay.max;
/** Cycle `n` of the rotation: the whole list in a seeded order. */
const cycles = new Map<number, Contract[]>();
function cycle(n: number): Contract[] {
  const known = cycles.get(n);
  if (known) return known;
  const shuffled = rngFor(`job-board:cycle:${n}`).shuffle([...CONTRACTS]) as Contract[];
  // A contract that closed the previous shuffle waits until later in this one, so it is not posted two days running.
  const recent = new Set<Contract>(n > 0 ? cycle(n - 1).slice(-SPACING) : []);
  const early = shuffled.slice(0, SPACING);
  const order: Contract[] = [...early.filter((contract) => !recent.has(contract)), ...shuffled.slice(SPACING), ...early.filter((contract) => recent.has(contract))];
  cycles.set(n, order);
  return order;
}

/**
 * The contracts posted on `day`, routine first. Days before the epoch show the first day's board. `worldFlags` are the
 * World Changes the story has set (app/story/world-state.ts): a contract gated on them is posted too, every day they hold.
 */
export function boardFor(day = boardDay(), worldFlags: Set<string> = new Set()): Contract[] {
  const index = Math.max(0, dayIndex(day));
  let start = 0;
  for (let past = 0; past < index; past += 1) start += postedOn(past);
  // Where one shuffle ends and the next begins, a contract could come up twice in a day: the board skips the repeat.
  const posted: Contract[] = [];
  for (let slot = start; posted.length < postedOn(index); slot += 1) {
    const contract = cycle(Math.floor(slot / CONTRACTS.length))[slot % CONTRACTS.length];
    if (!posted.includes(contract)) posted.push(contract);
  }
  posted.push(...WORLD_CONTRACTS.filter((contract) => worldAllows(contract.requires, worldFlags)));
  const rank = Object.keys(config.tiers);
  return posted.sort((a, b) => rank.indexOf(a.tier) - rank.indexOf(b.tier));
}

/** The Quick Duel for a contract: your fighter against its opponent, the twist as an engine position. */
export function contractSetup(day: string, contract: Contract, fighterId: string) {
  const twist = contract.twist ?? {};
  const you = { ...(twist.yourHp ? { hp: twist.yourHp } : {}), ...(twist.yourFocus ? { focus: twist.yourFocus } : {}), ...(twist.yourEquipment ? { equipment: twist.yourEquipment } : {}) };
  const them = { ...(twist.opponentHp ? { maxHp: twist.opponentHp, hp: twist.opponentHp } : {}), ...(twist.opponentEquipment ? { equipment: twist.opponentEquipment } : {}) };
  return {
    fighterId, opponentId: contract.opponent, seed: seedOf(`job-board:${day}:${contract.id}`), difficulty: tierOf(contract).difficulty,
    position: { seats: [you, them] },
    event: { kind: "contract", id: `${day}/${contract.id}` },
  };
}

/** The day and contract from a contract bout's event id ("2026-12-05/job-07"). */
export function parseContractEvent(id: string) {
  const [day, contractId] = id.split("/");
  const contract = contractById(contractId ?? "");
  return day && contract ? { day, contract } : null;
}

// ---------- Progress (app/today/job-progress.ts) ----------
/** Your Job Board progress, reading version 1 saves with each contract's client. */
export const readJobs = () => readJobProgress((contractId) => contractById(contractId)?.client ?? "");
/** The contracts completed on `day`. */
export const completedOn = (day = boardDay()) => completedOnDay(readJobs(), day);
/** File a won contract: who did it, for whom, and whether it was dispatched. Returns the progress before and after. */
export function fileCompletion(day: string, contract: Contract, fighters: string[], dispatched = false) {
  const before = readJobs();
  const after = writeJobProgress(completeContract(before, { day, contractId: contract.id, client: contract.client, fighters, ...(dispatched ? { dispatched } : {}), at: new Date().toISOString() }));
  return { before, after };
}

/** A twist in words, for the contract card. */
export function twistLines(contract: Contract, nameOf: (id: string) => string) {
  const twist = contract.twist ?? {};
  return [
    twist.opponentHp && `Opponent has ${twist.opponentHp} HP`,
    twist.opponentEquipment?.length && `Opponent carries ${twist.opponentEquipment.map(nameOf).join(", ")}`,
    twist.yourHp && `You start at ${twist.yourHp} HP`,
    twist.yourFocus && `You start with ${twist.yourFocus} Focus`,
    twist.yourEquipment?.length && `You carry ${twist.yourEquipment.map(nameOf).join(", ")}`,
  ].filter(Boolean) as string[];
}
