// Job Board dispatch (owner decision 162): send a crew of one to three fighters on a contract instead of fighting it
// yourself. The bout is played out by the computer the moment the crew leaves (seeded, so it replays exactly); the
// result is revealed when the crew comes back, after a time set by the contract's tier. Fighters on a job cannot be
// picked for battle meanwhile. A dispatched contract pays part of its fee (content/packs.json earnRules.jobBoard).
//
// Crews: one fighter is a Quick Duel. Three fighters are a Tag Team against the opponent and two of their seeded
// friends; a crew of two brings the client along as the third (a Tag Team needs three).
// Field kit: each fighter tears open a seeded loaner pack from one Second Printing series and takes three of its cards into
// the crew's deck, for this job only. Kit cards never enter the Collection.
// Synergy: allies and mentors in the crew help (+1 Focus at the start for each pair, up to +3); rivals bicker (−2
// starting HP for each pair). Relationships are narrative ties from the Personnel Files, never factions.
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { KIT_SERIES } from "./job-cards.ts";
import { Rng } from "../../engine/rng.mjs";
import { BOARD, contractSetup, tierOf, type Contract } from "./job-board.ts";
import { readJobProgress, writeJobProgress, type JobProgress } from "./job-progress.ts";

const FIGHTERS = FIGHTER_CARDS.map((card) => card.catalogId);
// Field kits are torn from the Second Printing series (cut-over M12): Market cards that run, by catalog ID.
const BOOSTERS = KIT_SERIES;

export const KIT_SIZE = 3;
export const MAX_CREW = 3;
const FRIENDLY = new Set(["ally", "mentor"]);
const HOSTILE = new Set(["rival", "professional_rival"]);

/** A relationship tie between two fighters, as the Personnel Files record it. */
export type Tie = { a: string; b: string; type: string };
type Synergy = { friends: Tie[]; rivals: Tie[]; focus: number; hpPenalty: number };
export type Dispatch = {
  id: string; day: string; contractId: string; crew: string[]; team: string[]; opponents: string[];
  pack: string; kits: Record<string, string[]>; synergy: Synergy; startedAt: string; readyAt: string;
  won: boolean; rounds: number; collected: boolean;
};

/** Minutes a crew is away on a contract of this tier. */
export const awayMinutes = (contract: Contract) => (BOARD.tiers[contract.tier] as { dispatchMinutes?: number }).dispatchMinutes ?? 30;

function seedOf(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0) || 1;
}
const rngFor = (text: string) => { const rng = new Rng(seedOf(text)); for (let warm = 0; warm < 3; warm += 1) rng.next(); return rng; };

/** The ties inside a crew, and what they do: friends add Focus, rivals cost HP. */
export function synergyOf(team: string[], ties: Tie[]): Synergy {
  const inTeam = new Set(team);
  const seen = new Set<string>();
  const inside = ties.filter((tie) => {
    const key = [tie.a, tie.b].sort().join("+");
    if (tie.a === tie.b || !inTeam.has(tie.a) || !inTeam.has(tie.b) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const friends = inside.filter((tie) => FRIENDLY.has(tie.type));
  const rivals = inside.filter((tie) => HOSTILE.has(tie.type));
  return { friends, rivals, focus: Math.min(3, friends.length), hpPenalty: 2 * rivals.length };
}

/** Each fighter's field kit: three cards from one seeded booster series. */
export function fieldKits(dispatchId: string, crew: string[]) {
  const rng = rngFor(`job-dispatch:kit:${dispatchId}`);
  const pack = rng.pick(BOOSTERS)!;
  const kits: Record<string, string[]> = {};
  for (const fighterId of crew) kits[fighterId] = rng.shuffle([...pack.cards]).slice(0, KIT_SIZE);
  return { pack, kits };
}
export const packName = (id: string) => BOOSTERS.find((pack) => pack.id === id)?.name ?? "a loaner pack";

/** The team that fights: the crew, plus the client when a crew of two needs a third. */
export const teamFor = (contract: Contract, crew: string[]) => crew.length === 2 ? [...crew, contract.client] : crew;

/** The opponent's side: alone against one fighter, else with two seeded friends who are not on the job. */
function opponentsFor(dispatchId: string, contract: Contract, team: string[]) {
  if (team.length === 1) return [contract.opponent];
  const busy = new Set([...team, contract.opponent, contract.client]);
  const rng = rngFor(`job-dispatch:opponents:${dispatchId}`);
  return [contract.opponent, ...rng.shuffle(FIGHTERS.filter((id) => !busy.has(id))).slice(0, 2)];
}

/** Everything needed to play a dispatch out: the engine setup and what the crew took with them. */
export function planDispatch(day: string, contract: Contract, crew: string[], ties: Tie[]) {
  const id = `${day}/${contract.id}`;
  const team = teamFor(contract, crew);
  const opponents = opponentsFor(id, contract, team);
  const { pack, kits } = fieldKits(id, crew);
  const synergy = synergyOf(team, ties);
  const base = contractSetup(day, contract, crew[0]);
  const you = base.position.seats[0] as { hp?: number; focus?: number; equipment?: string[] };
  const startHp = (you.hp ?? 25) - synergy.hpPenalty;
  const seat0 = { ...you, deck: Object.values(kits).flat(), ...(synergy.focus || you.focus ? { focus: (you.focus ?? 0) + synergy.focus } : {}), ...(synergy.hpPenalty ? { hp: Math.max(1, startHp) } : {}) };
  const setup = team.length === 1
    ? { mode: "quick-duel" as const, seed: base.seed, fighters: [crew[0], contract.opponent], position: { seats: [seat0, base.position.seats[1]] } }
    : { mode: "tag-team" as const, seed: base.seed, fighters: [team[0], opponents[0]], rosters: [team, opponents], position: { seats: [seat0, base.position.seats[1]] } };
  return { id, team, opponents, pack: pack.id, kits, synergy, setup: { ...setup, difficulty: tierOf(contract).difficulty, event: { kind: "contract-dispatch", id } } };
}

// ---------- Store (inside the Job Board progress, so save files carry it) ----------
type WithDispatches = JobProgress & { dispatches?: Dispatch[] };
export const dispatchesOf = (progress: JobProgress = readJobProgress()) => (progress as WithDispatches).dispatches ?? [];
const saveDispatches = (dispatches: Dispatch[]) => writeJobProgress({ ...readJobProgress(), dispatches } as WithDispatches);

/** File a dispatch that has been played out. Old collected ones are trimmed to the last 30. */
export function fileDispatch(dispatch: Dispatch) {
  const kept = dispatchesOf().filter((entry) => entry.id !== dispatch.id);
  const collected = kept.filter((entry) => entry.collected).slice(-30);
  saveDispatches([...kept.filter((entry) => !entry.collected), ...collected, dispatch]);
}
export function markCollected(id: string) {
  saveDispatches(dispatchesOf().map((entry) => entry.id === id ? { ...entry, collected: true } : entry));
}

/** Fighters still out on a job at `now`, with when each comes back. */
export function awayFighters(now = Date.now(), progress?: JobProgress) {
  const away = new Map<string, string>();
  for (const dispatch of dispatchesOf(progress)) {
    if (Date.parse(dispatch.readyAt) <= now) continue;
    for (const id of dispatch.crew) away.set(id, dispatch.readyAt);
  }
  return away;
}
export const dispatchFor = (day: string, contractId: string, progress?: JobProgress) => dispatchesOf(progress).find((entry) => entry.id === `${day}/${contractId}`) ?? null;

/** "back in 12 min", "back in 1 h 5 min" or "back now". */
export function backIn(readyAt: string, now = Date.now()) {
  const minutes = Math.ceil((Date.parse(readyAt) - now) / 60_000);
  if (minutes <= 0) return "back now";
  return minutes >= 60 ? `back in ${Math.floor(minutes / 60)} h ${minutes % 60} min` : `back in ${minutes} min`;
}
