// The result of a finished special match, written by the mat the moment it settles, before any verdict that loads on
// demand runs. A mode whose verdict could not run (a deploy replaced its file mid-match, the page was closed) files the
// result from here on its next visit, so a won bout is never lost. Tiny and framework-free: the mat imports it.

/** What a verdict needs to read a finished seat: HP, and for a Boss Blitz bout the boss flag and the roster. */
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
import type { Payroll } from "../career/career.ts";
import { guardUnreadable, isJsonList } from "../platform/unreadable-saves.ts";
type FinishedSeat = { hp: number; isBoss?: boolean; activeIndex?: number; roster?: { hp?: number; knockedOut: boolean }[] | null };
export type BoutMerit = { merit: number; reason: Payroll["reason"]; timesheetExempt?: true; replay?: true };
/** `matchId`: the match as the career filed it (its id carries the seed actually dealt, a restarted bout's included). */
type FinishedBout = { kind: string; id: string; winner: number | null; human: number; seats: FinishedSeat[]; rounds?: number; pay?: BoutMerit; how?: "hand" | "watched"; matchId?: string };

/** The small part of the payroll that can travel back to a campaign board. Reward granting stays in the career. */
export function boutMerit(payroll: Payroll | null): BoutMerit | undefined {
  if (!payroll) return undefined;
  return {
    merit: payroll.merit, reason: payroll.reason,
    ...(payroll.lines.some((line) => line.id === "timesheet-exempt") ? { timesheetExempt: true } : {}),
    ...(payroll.lines.some((line) => line.id === "story-replay") ? { replay: true } : {}),
  };
}

const KEY = saveKey("finished-bouts-v1");
const KEEP = 20;

function storage(): Pick<Storage, "getItem" | "setItem"> | null {
  return saveStorage.available ? saveStorage : null;
}

const isBout = (value: unknown): value is FinishedBout => Boolean(value) && typeof (value as FinishedBout).kind === "string"
  && typeof (value as FinishedBout).id === "string" && Array.isArray((value as FinishedBout).seats);

/** Every finished bout still remembered, oldest first. */
export function readFinishedBouts(store: Pick<Storage, "getItem" | "setItem"> | null = storage()): FinishedBout[] {
  try {
    const parsed = JSON.parse(store?.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isBout) : [];
  } catch { /* storage blocked or the record unreadable: use the fallback */ return []; }
}

/** Remember a finished bout (once per kind and id; the newest few are kept). */
export function noteFinishedBout(bout: FinishedBout, store: Pick<Storage, "getItem" | "setItem"> | null = storage()) {
  const kept = readFinishedBouts(store).filter((entry) => entry.kind !== bout.kind || entry.id !== bout.id);
  guardUnreadable(store, KEY, "list of recent bout results", isJsonList);
  try { store?.setItem(KEY, JSON.stringify([...kept, bout].slice(-KEEP))); } catch { /* storage blocked: the verdict on screen still files it */ }
}

/** The finished bout of this kind and id, if the mat noted one. */
export const finishedBout = (kind: string, id: string, store: Pick<Storage, "getItem" | "setItem"> | null = storage()) =>
  readFinishedBouts(store).find((entry) => entry.kind === kind && entry.id === id) ?? null;

/** A finished game's seats, reduced to what a verdict reads. */
export function finishedSeats(players: readonly FinishedSeat[]): FinishedSeat[] {
  return players.map((seat) => ({
    hp: seat.hp, ...(seat.isBoss ? { isBoss: true } : {}), ...(seat.activeIndex !== undefined ? { activeIndex: seat.activeIndex } : {}),
    ...(seat.roster ? { roster: seat.roster.map((member) => ({ hp: member.hp, knockedOut: member.knockedOut })) } : {}),
  }));
}

/**
 * What the mat notes the moment a special match ends: its event, the winner, the human seat and the seats a verdict
 * reads. Null for an ordinary match (no event kind and id) or one still being played.
 */
export function finishedBoutOf(
  event: { kind?: string; id?: string } | undefined, game: { winner: number | null; round?: number; players: readonly FinishedSeat[] }, human: number,
): FinishedBout | null {
  if (!event?.kind || !event.id || game.winner === null) return null;
  return { kind: event.kind, id: event.id, winner: game.winner, human, seats: finishedSeats(game.players), ...(game.round ? { rounds: game.round } : {}) };
}
