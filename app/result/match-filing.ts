// Filing a finished match in one place, the moment it ends, whoever was at the table (docs/auto-battle-plan.md §3.7):
// on the mat, or in the background when Auto finished the bout while its player was away (app/mat/auto-runner.ts).
// Idempotent by result id (match id + decision count), in memory and in storage, so a match is filed exactly once
// even if the mat, a hidden-tab timer and a reload all try. Framework-free: the stores it calls guard their storage.
import { matchIdFor, type Payroll } from "../career/career.ts";
import { recordSessionResult } from "../career/career-match.ts";
import { dailyResultOf } from "../today/daily-bout.ts";
import { fileDailyResult } from "../today/daily-store.ts";
import { fileDailyChallenge, type DailyChallengeFiling, type FinishedGame } from "../today/daily-reward.ts";
import { browserRewardCareer } from "../today/daily-reward-career.ts";
import { localDayNumber } from "../today/local-day.ts";
import type { EngineSession } from "../mat/engine-session.ts";
import { boutMerit, finishedBoutOf, noteFinishedBout } from "./finished-bouts.ts";
import { FILED_WITHOUT_ID, KIND_FILERS, type FinishedEvent } from "./match-kind-filers.ts";
import { foughtYourself } from "./merit-split.ts";
import { recordFiling, type SealStep } from "../career/personnel.ts";
import { filesPersonnel, personnelFiling } from "../career/personnel-filing.ts";
import { fingerprint, saveStorage } from "../platform/save-store.ts";
import { knockoutHp } from "../career/spare-uniform.ts";
import { isPractice, noteRedoResult } from "./redo.ts";
import { fileRivalryKnockouts } from "../home/rivalry-store.ts";
import { filedEvents } from "../../engine/scoring.mjs";

import { saveKey } from "../platform/save-manifest.ts";
import { isJsonList, writeGuarded } from "../platform/unreadable-saves.ts";
/** The calls these records need; app/platform/save-store.ts provides them in the browser, a test hands in its own. */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What the Forge Five did in the match (app/forge/forge-ledger-record.ts), kept for the receipt. */
type FiledForge = { lines: unknown[]; awarded: unknown[] };

/**
 * What filing a match did: its payroll (null without a career or for a match that does not pay), the step it made in
 * its fighter's Personnel record (a reel's payoff reads it), the Forge Five's record, for the Daily Bout whether it was
 * official, and the special match's own filing (app/result/match-kind-filers.ts).
 */
export type FiledMatch = { resultId: string; payroll: Payroll | null; seal?: SealStep; forge?: FiledForge; daily?: FiledDaily; event?: unknown; practice?: true };
/** A Daily Bout's filing: whether it was the day's official result, Auto's share, and how it did against the challenge. */
export type FiledDaily = { official: boolean; assisted: boolean; challenge?: DailyChallengeFiling | null };

/** The stores a filing writes to. The browser's are the defaults; Node tests hand in their own. */
type FilingDeps = {
  storage: Store | null;
  recordResult: (session: EngineSession) => Payroll | null;
  recordForge: (session: EngineSession) => FiledForge | void;
  recordPersonnel: (session: EngineSession, resultId: string) => SealStep | null | void;
  fileDaily: (result: NonNullable<ReturnType<typeof dailyResultOf>>) => boolean;
  /** The Daily Bout's challenge and its card (app/today/daily-reward.ts); left out, not checked (Node tests that do not exercise it). */
  fileChallenge?: (session: EngineSession, seat: number) => DailyChallengeFiling | null;
  /** A special match's own filing by kind; left out, none (Node tests that do not exercise it). */
  fileEvent?: (kind: string, event: FinishedEvent) => unknown;
  /** How a practice redo ended, for the Kata list (app/result/redo.ts); left out, not noted. */
  noteRedo?: (id: string, resultId: string, won: boolean) => void;
  /** Department Rivalry's K.O.s (app/home/rivalry-store.ts); left out, none (Node tests that do not exercise it). */
  fileRivalry?: (match: { events: readonly object[]; seat: number; resultId: string; auto: boolean }) => void;
};

const LEDGER_KEY = saveKey("filed-matches-v1");
const KEEP = 30;
const filedNow = new Map<string, FiledMatch>();

/** A practice redo never shares an id with the match it was cut from (the Daily's own practice is named apart). */
const practicePrefix = (session: EngineSession) => (isPractice(session.setup) ? session.setup.event?.kind === "daily" ? "daily-practice:" : "redo:" : "");

/**
 * A stable id for this result of this match: a rematch with the same seed is a different result, and a practice redo
 * never shares an id with the match it was cut from. Two runs of one match are told apart by what they file as (a Story
 * bout and a contract can share a seed and fighters) and by the decisions they took, not only how many: a bout handed
 * to Auto can take as many decisions as one fought by hand. Setup and decisions are what a saved session restores, so a
 * reload keeps the id; who made each decision is left out, as a restore does not always bring that back.
 */
export const resultIdOf = (session: EngineSession) => {
  const event = session.setup.event?.kind ? `:${session.setup.event.kind}:${session.setup.event.id ?? ""}` : "";
  return `${practicePrefix(session)}${matchIdFor(session.setup)}${event}:${session.decisions.length}:${fingerprint(JSON.stringify(session.decisions))}`;
};

/**
 * The id this result was filed under before ids told runs apart (match and decision count). A save filed before that
 * change still holds it, and a result found under it must not file again: its Rivalry K.O.s and contract outcome would
 * count twice. Remove once the 30-entry ledger has turned over (early 2027).
 */
const legacyResultIdOf = (session: EngineSession) => {
  return `${practicePrefix(session)}${matchIdFor(session.setup)}:${session.decisions.length}`;
};

/** The id a finished match's result goes by on its result sheet (Personnel's win, the verdicts): the one it was filed
 * under (an old-format id for a result filed before ids told runs apart), else the one it files under. */
export const filedResultId = (session: EngineSession, filed: FiledMatch | null) => filed?.resultId ?? resultIdOf(session);

function readLedger(storage: Store | null): FiledMatch[] {
  try {
    const parsed = JSON.parse(storage?.getItem(LEDGER_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry?.resultId === "string") : [];
  } catch { return []; }
}

function remember(storage: Store | null, filed: FiledMatch) {
  filedNow.set(filed.resultId, filed);
  const kept = readLedger(storage).filter((entry) => entry.resultId !== filed.resultId);
  writeGuarded(storage, LEDGER_KEY, JSON.stringify([...kept, filed].slice(-KEEP)), "filed-matches list", isJsonList); // storage blocked: memory keeps it this visit
}

/** What was filed for this result, if it has been. */
/** The match's log as it files: a 1v1 K.O. win gains the closing "knockout" entry its log never wrote (engine/scoring.mjs). */
const closedLog = (game: EngineSession["game"]) => filedEvents({
  events: game.events as object[], winner: game.winner, reason: (game as unknown as { reason?: string }).reason, round: game.round,
  players: game.players.map((player, id) => ({ id, hp: player.hp ?? 0 })),
}) as readonly object[];

export function filedMatch(resultId: string, storage: Store | null = browserStorage()): FiledMatch | null {
  return filedNow.get(resultId) ?? readLedger(storage).find((entry) => entry.resultId === resultId) ?? null;
}

/** The player's seat, and whether Auto played any of its turns. */
function ownSeat(session: EngineSession) {
  const seat = session.setup.humanSeats[0] ?? 0;
  return { seat, assisted: session.turnSplit(seat).autoTurns > 0 };
}

/** What a kind's own filer reads of the finished match; `payroll`: what the match itself paid, filed just before. */
function finishedEvent(session: EngineSession, seat: number, resultId: string, payroll: Payroll | null): FinishedEvent {
  const { game, setup } = session;
  const opponent = game.players[seat === 0 ? 1 : 0] as { hp?: number; maxHp?: number } | undefined;
  return {
    id: setup.event?.id ?? "",
    resultId,
    won: game.winner === seat,
    hpAfter: game.players[seat]?.hp ?? 0,
    opponentHpAfter: knockoutHp(game.players as { hp?: number; isBoss?: boolean }[], seat),
    opponentId: setup.fighters[1] ?? "",
    fighterId: setup.fighters[0] ?? "",
    // A Case File's task force clears all three stages on a win; otherwise the stage it reached.
    stagesCleared: game.winner === seat ? 3 : Math.max(0, Number((game as unknown as { stageIndex?: number }).stageIndex ?? 0)),
    foughtYourself: foughtYourself(session.turnSplit(seat)),
    ...(session.turnSplit(seat).autoTurns > 0 ? { control: session.turnSplit(seat) } : {}),
    record: { seat, events: game.events, winner: game.winner, rounds: game.round, players: game.players.map((player, id) => ({ id, hp: player.hp ?? 0 })) },
    damageDealt: Math.max(0, (opponent?.maxHp ?? 0) - (opponent?.hp ?? 0)),
    ...(setup.event?.attemptId ? { attemptId: setup.event.attemptId } : {}),
    bossRevision: setup.bossRevision ?? null,
    payroll,
  };
}

/**
 * File a finished match once: the career receipt (with its Auto split) and the Forge ledger, the noted bout that a
 * mode's home files on its next visit (Story Mode, decision 232), Personnel, the Daily Bout score (marked assisted
 * when Auto played any turn) and the special match's own filing (the Corporate Ladder run, a Case File, a Job Board
 * contract) and Department Rivalry's K.O.s. `pays: false` (a puzzle mat with no result screen) files the bout and Personnel but no payroll. Returns
 * what was filed, the earlier filing if this result was already filed, or null while the match is still running or
 * when it belongs to more than one person (a match between friends files nothing).
 */
export function fileFinishedMatch(session: EngineSession, deps: FilingDeps = browserDeps(), { pays = true }: { pays?: boolean } = {}): FiledMatch | null {
  if (!session.over || session.setup.humanSeats.length !== 1) return null;
  const resultId = resultIdOf(session);
  const known = filedMatch(legacyResultIdOf(session), deps.storage) ?? filedMatch(resultId, deps.storage);
  if (known) return known;
  const { seat, assisted } = ownSeat(session);
  if (isPractice(session.setup)) return filePractice(session, resultId, seat, deps);
  const payroll = pays ? deps.recordResult(session) : null;
  const forge = pays ? deps.recordForge(session) : undefined;
  const bout = finishedBoutOf(session.setup.event, session.game, seat);
  if (bout) {
    const pay = bout.kind === "saga" || bout.kind === "incident" ? boutMerit(payroll) : undefined;
    const how = bout.kind === "saga" && !foughtYourself(session.turnSplit(seat)) ? "watched" : undefined;
    noteFinishedBout({ ...bout, matchId: matchIdFor(session.setup), ...(pay ? { pay } : {}), ...(how ? { how } : {}) }, deps.storage);
  }
  const seal = filesPersonnel(session.setup) ? deps.recordPersonnel(session, resultId) : null;
  const daily = dailyResultOf(session.game, session.setup, seat, { assisted });
  const kind = session.setup.event?.kind;
  // A match Auto played (fewer than half its turns by hand) counts its K.O.s at the Rivalry's Auto weight.
  if (pays) deps.fileRivalry?.({ events: closedLog(session.game), seat, resultId, auto: !foughtYourself(session.turnSplit(seat)) });
  const event = kind && (session.setup.event?.id || FILED_WITHOUT_ID.has(kind)) && deps.fileEvent ? deps.fileEvent(kind, finishedEvent(session, seat, resultId, payroll)) : undefined;
  const filed: FiledMatch = {
    resultId, payroll,
    ...(seal ? { seal } : {}),
    ...(forge && forge.lines.length ? { forge } : {}),
    ...(daily ? { daily: { official: deps.fileDaily(daily), assisted, challenge: deps.fileChallenge?.(session, seat) ?? null } } : {}),
    ...(event !== undefined ? { event } : {}),
  };
  remember(deps.storage, filed);
  return filed;
}

/**
 * A practice redo (the earn gate, engine/economy/earn-rules.mjs): no payroll, Forge stamps, noted bout, Personnel, Daily
 * score or mode filing. Only the Kata list hears how the try went, and a Daily Bout retry that meets the day's challenge
 * still earns the day's card (app/today/daily-reward.ts).
 */
function filePractice(session: EngineSession, resultId: string, seat: number, deps: FilingDeps): FiledMatch {
  const kind = session.setup.event?.kind;
  if (kind === "redo") deps.noteRedo?.(session.setup.event?.id ?? "", resultId, session.game.winner === seat);
  // A practice retry of the Daily Bout never changes the official result, but meeting the challenge still earns the day's card.
  const daily = kind === "daily" ? { official: false, assisted: ownSeat(session).assisted, challenge: deps.fileChallenge?.(session, seat) ?? null } : undefined;
  const filed: FiledMatch = { resultId, payroll: null, practice: true, ...(daily ? { daily } : {}) };
  remember(deps.storage, filed);
  return filed;
}

/** The device's save store (app/platform/save-store.ts): every record goes through the adapter and is listed in app/platform/save-manifest.ts. */
const browserStorage = (): Store | null => saveStorage;

/**
 * The browser's stores. The Forge ledger is loaded on first use (it is idempotent by match id, like the payroll), so the
 * app shell can finish a bout without loading the Forge; the mat, which has it loaded, hands in its own `recordForge`
 * so the receipt can show the stamps a forged card earned.
 */
export function browserDeps(overrides: Partial<FilingDeps> = {}): FilingDeps {
  return {
    storage: browserStorage(),
    recordResult: (session) => recordSessionResult(session),
    recordForge: (session) => { void import("../forge/forge-ledger-record").then(({ recordForgeMatch }) => recordForgeMatch(session)); },
    // A Story bout files under its match id, as Watch and Quick-file do, so one bout counts once however it was played.
    recordPersonnel: (session, resultId) => recordFiling(personnelFiling(session, session.setup.humanSeats[0] ?? 0, resultId)),
    fileDaily: fileDailyResult,
    fileChallenge: (session, seat) => fileDailyChallenge(session.game as unknown as FinishedGame, session.setup, seat, localDayNumber(), browserRewardCareer()),
    fileEvent: (kind, event) => KIND_FILERS[kind]?.(event),
    noteRedo: (id, resultId, won) => noteRedoResult(id, resultId, won),
    fileRivalry: fileRivalryKnockouts,
    ...overrides,
  };
}
