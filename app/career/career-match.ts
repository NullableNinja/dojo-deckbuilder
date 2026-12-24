// Turns a finished engine table into a career receipt and records it once. Framework-free, so the
// same call serves every engine table (Quick Duel, Tag Team, Boss Blitz, Clash) and Node tests.
import { usageKey } from "../../engine/economy/card-stamps.mjs";
import { careerStore, matchIdFor, type CareerStore, type MatchReceipt, type Payroll } from "./career.ts";
import { playsSecondPrinting, type EngineSession } from "../mat/engine-session.ts";
import { eventPays, eventPaysAs } from "../result/match-events.ts";
import { forgedCardIds, marketForged } from "../forge/forge-five.ts";
import { CARE_PACKAGE, carePackageUsed, loanedInstanceIds } from "../play/care-package.ts";
import { QUOTA_RULE_ID, quotaReceipt } from "../../engine/table-rules/quota.mjs";
import { isPractice } from "../result/match-events.ts";

type SeatFacts = { id: number; team?: number | string; isBoss?: boolean };
type BossFacts = { stageIndex?: number; stages?: { id: string }[]; bossRules?: { stages: { id: string }[] } };

/**
 * The Card Forge's test bench: forged cards dealt into a deck. It never pays. Forged cards placed in the Market (the
 * Forge Five, app/forge/forge-five.ts) are part of an ordinary match, and it pays as usual.
 */
export const isTestBench = (table: SessionSetupTable) => Boolean(table?.customCards?.length) && !marketForged(table);
type SessionSetupTable = EngineSession["setup"]["table"];
/** A match receipt, plus Hit Your Numbers' quarters (house rule Quota) when the table played it: paid per quarter met. */
export type FiledMatchReceipt = Omit<MatchReceipt, "day" | "at"> & { quota?: { quarters: number; met: number; missed: number } };

/** The player's quarters at a Quota table (engine/table-rules/quota.mjs), or null at any other table. */
function quotaFiled(session: EngineSession, seat: number): FiledMatchReceipt["quota"] | null {
  if (!session.setup.table?.houseRules?.includes(QUOTA_RULE_ID)) return null;
  const { quarters, met, missed } = quotaReceipt(session.game.events, seat);
  return { quarters, met, missed };
}

/**
 * The cards a seat played in this match (Attacks and support cards; not the starter deck), by card-stamp key. Care
 * Package cards are on loan for the bout, and forged cards are not printed, so neither earns card stamps.
 */
export function cardsPlayed(session: Pick<EngineSession, "setup" | "decisions" | "game"> & { decidedByAuto?: (index: number) => boolean }, seat: number): Record<string, number> {
  // A class name would not survive minification; the setup says which cards were on the table.
  const edition = playsSecondPrinting(session.setup) ? "second-printing" : "first-printing";
  const loaned = loanedInstanceIds(session.game?.players[seat]);
  const played: Record<string, number> = {};
  const forged = forgedCardIds(session.setup.table);
  for (const [index, decision] of (session.decisions ?? []).entries()) {
    if (decision.kind !== "action" || decision.action.playerId !== seat || !decision.action.cardId) continue;
    // Card stamps count the cards you played yourself, not those Auto played for you.
    if (session.decidedByAuto?.(index)) continue;
    if (decision.action.type !== "play-attack" && decision.action.type !== "play-card") continue;
    if (loaned.has(decision.action.cardId)) continue;
    const catalogId = decision.action.cardId.split("#")[0];
    if (catalogId.startsWith("DDB-STA-") || forged.has(catalogId)) continue;
    const key = usageKey(catalogId, edition);
    played[key] = (played[key] ?? 0) + 1;
  }
  return played;
}

/** How much of the match Auto played for the player's seat (and how much of it unwatched), or null when they played every turn themself. */
function autoControl(session: EngineSession): { turns: number; autoTurns: number; unwatchedTurns?: number; watchedSpeeds?: Record<string, number> } | null {
  const split = session.turnSplit?.();
  return split && split.autoTurns > 0 ? split : null;
}

/**
 * The receipt fields a match's setup decides before a turn is played. A finished match's receipt (matchReceipt) and a
 * forecast of what a win would pay (app/result/win-pay.ts) both start from it, so the two file the same table and mode.
 */
export function setupReceipt(setup: EngineSession["setup"], { auto = false }: { auto?: boolean } = {}) {
  const paysAs = eventPaysAs(setup.event?.kind);
  return {
    matchId: matchIdFor(setup),
    // An event that pays as another mode (the Quarterly Review: as a Quick Duel) files that mode and no Boss stage.
    mode: paysAs ?? setup.mode,
    // A table with a card pool is a career table; without one it is Open Dojo (earns nothing).
    // The Daily Bout and Orientation Day use the full catalog (the same table for everyone) and still pay.
    // The Card Forge's test bench (forged cards dealt into a deck) never pays: it files as Open Dojo. The Forge Five in
    // the Market pay like any other match, Ladder auto-battles on the auto-battle table (decision 209).
    table: isTestBench(setup.table) ? "open-dojo" : auto ? "auto-battle" : setup.career || setup.table?.cardPool || eventPays(setup.event?.kind) ? "vs-bots" : "open-dojo",
    ...(setup.event?.kind ? { event: setup.event.kind } : {}),
    ...(setup.event?.runId ? { runId: setup.event.runId } : {}),
    ...(auto && setup.event?.kind === "weekly" ? { timesheet: { source: "quarterly-review" } } as const : {}),
    // A story chapter's bout names its chapter, and whether winning it finishes the chapter (earnRules.storyReplay).
    ...(setup.event?.chapter ? { chapter: setup.event.chapter, ...(setup.event.finishes ? { finishes: true } : {}), ...(setup.event.finishedBefore ? { finishedBefore: setup.event.finishedBefore } : {}), ...(setup.event.slot ? { slot: setup.event.slot } : {}), ...(setup.event.act ? { act: setup.event.act } : {}) } : {}),
    // A Care Package match pays like any other; the receipt only notes it, so it never counts as a clean win.
    ...(carePackageUsed(setup) ? { assist: CARE_PACKAGE } : {}),
    difficulty: setup.difficulty,
  } satisfies Partial<FiledMatchReceipt>;
}

/**
 * `auto`: the computer played your seat (a Field Test auto-battle). It files on the auto-battle table, which pays part
 * of the Merit and no tickets, and stamps no cards, since you did not play them. A match on the mat where the player
 * handed their seat to Auto for some turns files as usual with its `control` split (docs/auto-battle-plan.md §3.8).
 */
/** `forfeit`: the player started the bout over before it ended; it files as a loss, so starting over never dodges one. */
export function matchReceipt(session: EngineSession, { auto = false, forfeit = false }: { auto?: boolean; forfeit?: boolean } = {}): FiledMatchReceipt | null {
  const { game, setup } = session;
  const result = forfeit ? "loss" : matchOutcome(session, { auto });
  if (!result) return null;
  const humans = auto ? [0] : setup.humanSeats;
  const seats = game.players as unknown as SeatFacts[];
  const boss = game as unknown as BossFacts;
  const control = auto ? null : autoControl(session);
  const quota = auto ? null : quotaFiled(session, humans[0] ?? 0);
  return {
    ...setupReceipt(setup, { auto }),
    played: auto ? {} : cardsPlayed(session, humans[0] ?? 0),
    ...(control ? { control } : {}),
    ...(quota ? { quota } : {}),
    result: result === "win" ? "win" : "loss",
    rounds: game.round,
    promotions: game.events.filter((event) => event.type === "promotion" && humans.includes(Number(event.player))).length,
    opponents: seats.filter((seat) => !humans.includes(seat.id)).length,
    ...(eventPaysAs(setup.event?.kind) ? {} : { bossStage: (boss.stages ?? boss.bossRules?.stages)?.[boss.stageIndex ?? -1]?.id }),
    ...raisedStake(game),
  };
}

/** Escalate to HR (engine/table-rules/stakes.mjs): the stake the bout ended at, on the receipt only when it was raised. */
function raisedStake(game: EngineSession["game"]): { stake?: number } {
  const stake = (game as unknown as { stakes?: { stake?: number } }).stakes?.stake ?? 1;
  return stake > 1 ? { stake } : {};
}

/**
 * How a finished match went for the player's side (`auto`: the computer played seat 0 for them): a win when one of
 * their seats won, or a non-Boss teammate did. Null while the match is still running.
 */
export function matchOutcome(session: Pick<EngineSession, "game" | "setup">, { auto = false }: { auto?: boolean } = {}): "win" | "loss" | null {
  const { game, setup } = session;
  if (game.winner === null) return null;
  const humans = auto ? [0] : setup.humanSeats;
  const seats = game.players as unknown as SeatFacts[];
  const winner = seats[game.winner];
  const humanTeam = seats[humans[0] ?? 0]?.team;
  return humans.includes(game.winner) || Boolean(winner && !winner.isBoss && humanTeam !== undefined && winner.team === humanTeam) ? "win" : "loss";
}

const recorded = new Map<string, Payroll>();

/**
 * Record a finished match in the career through its one reward door (careerStore.fileResult), once per match id even
 * if the result screen renders twice, and return its payroll. Null while the match is still running.
 */
export function recordSessionResult(session: EngineSession, store: CareerStore = careerStore): Payroll | null {
  // A practice redo (app/result/redo.ts) never reaches the reward door: the earn gate files nothing for it.
  if (isPractice(session.setup)) return null;
  const receipt = matchReceipt(session);
  if (!receipt) return null;
  const known = recorded.get(receipt.matchId);
  if (known) return known;
  const payroll = store.fileResult(receipt);
  recorded.set(receipt.matchId, payroll);
  return payroll;
}
