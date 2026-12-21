// Matches between friends, with no server. Pass-and-play shares one device. A postcard duel travels as links:
// the invite holds the seed and the host's fighter; every postcard after that holds the whole match so far
// (setup + decisions, see app/replay/replay-code.ts), addressed to the seat that moves next. Anyone can read or edit
// their copy (an open game); the engine replays every move, so a bad postcard simply refuses to open.
import { TABLE_REVISION, type EngineGame, type EnginePending, type SessionSetup } from "../mat/engine-session.ts";
import { LEGACY_EDITION, withEdition, type Edition } from "./editions.ts";
import { decodeBlob, decodeMatchOutcome, encodeBlob, encodeMatch } from "../replay/replay-code.ts";
import type { SavedSession } from "../mat/engine-session.ts";
import { stripInvisible } from "../platform/screen-name.ts";
import { tableWithMemo } from "../../engine/table-rules/memo.mjs";
import { cleanMemo, type HouseMemo } from "./office-memos/memo-store.ts";
import { reportAudit } from "../platform/internal-audit.ts";

export const INVITE_PREFIX = "PFI1";
export const POSTCARD_PREFIX = "PFP1";
/** Friendlies use the whole catalog and the default table, so neither friend's collection decides the match. */
export const FRIEND_TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[], cardPool: null };

/** The friendly table, with the Escalate to HR house rule (engine/table-rules/stakes.mjs) when the friends chose it. */
const ESCALATE_HOUSE_RULE = "escalate";
const friendTable = (escalate = false) => ({ ...FRIEND_TABLE, houseRules: escalate ? [ESCALATE_HOUSE_RULE] : [] });
/** The friendly table under a house memo (app/play/office-memos): the memo's switches and house rules over the friendly ones. */
const memoFriendTable = (memo: HouseMemo) => tableWithMemo(FRIEND_TABLE, memo) as typeof FRIEND_TABLE;

/** "auto": the Department answers my defense windows while I am away (best block). "ask": send me a postcard. */
export type Orders = "auto" | "ask";
export type FriendMeta = { kind: "hotseat" | "postcard"; id: string; names: [string, string]; orders: [Orders, Orders] };
/** `escalate`: the host chose the Escalate to HR house rule (raised stakes), so both devices build the same table. */
export type Invite = { id: string; seed: number; host: string; hostName: string; hostOrders: Orders; rulesVersion: string; edition?: Edition; escalate?: true; memo?: HouseMemo };
export type Postcard = { saved: SavedSession; meta: FriendMeta; to: number };

/** Windows a standing order may answer: answering an Attack, a Reaction, a Reversal. Never a turn of their own. */
const WINDOW_KINDS = new Set(["defense", "reaction", "reversal"]);

export const newDuelId = () => Math.random().toString(36).slice(2, 10);
/** A name as a match shows it: plain text, no invisible or direction-flipping characters, at most 24 characters. */
export const cleanName = (name: unknown, fallback: string) => [...stripInvisible(typeof name === "string" ? name : "")].slice(0, 24).join("") || fallback;

/**
 * A friend match is built the same way on both devices, so its edition travels with the invite (First Printing for older
 * invites). It is stamped with the current table revision: friend matches start from a hand-built save, and an unstamped
 * Second Printing save would be read as one from before Durability became a house rule (currentSetup).
 */
export function friendSetup(input: { seed: number; fighters: [string, string]; rulesVersion: string; id: string; kind: FriendMeta["kind"]; edition?: Edition; escalate?: boolean; memo?: HouseMemo | null }): SessionSetup {
  const edition = input.edition ?? LEGACY_EDITION;
  const table = input.memo ? memoFriendTable(input.memo) : friendTable(input.escalate);
  return { mode: "quick-duel", seed: input.seed, fighters: input.fighters, humanSeats: [0, 1], rulesVersion: input.rulesVersion, table: withEdition(table, edition), event: { kind: input.kind, id: input.id }, edition, tableRevision: TABLE_REVISION };
}

/** The seat whose turn or decision it is, or null when the engine can move on its own (or the match is over). */
export function seatToMove(game: EngineGame): number | null {
  if (game.winner !== null) return null;
  if (game.pendingChoice) return game.pendingChoice.playerId;
  if (game.phase === "Honor") return null;
  return game.activePlayer;
}

/** Whether standing orders answer this window for the absent friend: their defense, reaction or reversal, under "auto". */
export const answersByStandingOrders = (pending: EnginePending, absentSeat: number, orders: [Orders, Orders]) =>
  pending.playerId === absentSeat && orders[absentSeat] === "auto" && WINDOW_KINDS.has(pending.kind);

/** A standing order's answer for an absent friend's defense window, or null when they must decide themselves. */
export function standingAnswer(pending: EnginePending, absentSeat: number, orders: [Orders, Orders], best: (pending: EnginePending) => string): string | null {
  return answersByStandingOrders(pending, absentSeat, orders) ? best(pending) : null;
}

/**
 * Pass and play: the seat the device goes to after a move, or null when it stays (the holder moves next, the engine
 * moves on its own, or the other seat's window is a defense their standing orders answer).
 */
export function handoffSeat(game: EngineGame, viewSeat: number, isHuman: (seat: number) => boolean, orders: [Orders, Orders]): number | null {
  const seat = seatToMove(game);
  if (seat === null || seat === viewSeat || !isHuman(seat)) return null;
  return game.pendingChoice && answersByStandingOrders(game.pendingChoice, seat, orders) ? null : seat;
}

/** A rematch of a finished friendly: the same fighters, names, table and printing, with a new deal and match id. */
export function rematchSetup(setup: SessionSetup, seed: number, id: string): SessionSetup {
  return { ...setup, seed, event: { ...setup.event, kind: setup.event?.kind ?? "hotseat", id } };
}

// ---- What a link may hold ----------------------------------------------------------------------------------------
// Invites and postcards arrive from links anyone can edit: every field is checked before the page uses it, and one
// that does not fit makes the whole link unreadable (null), which the page answers with "this postcard can't be opened".

/** A duel id as newDuelId makes it: a short base36 word. */
const DUEL_ID = /^[0-9a-z]{1,16}$/;
/** A fighter's catalog ID or a rules revision: short plain text. */
const PLAIN = /^[\w.:-]{1,64}$/;
const LEGACY_RULES_LABEL = "v2.3 — Official Rules";
const ORDERS: ReadonlySet<unknown> = new Set<Orders>(["auto", "ask"]);
const FRIEND_KINDS: ReadonlySet<unknown> = new Set<FriendMeta["kind"]>(["hotseat", "postcard"]);
const EDITIONS: ReadonlySet<unknown> = new Set<Edition>([LEGACY_EDITION, "second-printing"]);
const isDuelId = (value: unknown): value is string => typeof value === "string" && DUEL_ID.test(value);
const isPlain = (value: unknown): value is string => typeof value === "string" && PLAIN.test(value);
export const isOrders = (value: unknown): value is [Orders, Orders] => Array.isArray(value) && value.length === 2 && value.every((entry) => ORDERS.has(entry));

/** An invite whose every field fits, its host's name cleaned like a typed one; null otherwise. */
export function validInvite(value: unknown): Invite | null {
  const invite = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof Invite, unknown>>;
  const validRevision = isPlain(invite.rulesVersion) || invite.rulesVersion === LEGACY_RULES_LABEL;
  const fits = isDuelId(invite.id) && Number.isSafeInteger(invite.seed) && isPlain(invite.host) && ORDERS.has(invite.hostOrders) && validRevision
    && (invite.edition === undefined || EDITIONS.has(invite.edition)) && (invite.escalate === undefined || invite.escalate === true);
  if (!fits) return null;
  // The house memo arrives from the same link: cleaned like a typed one, dropped when it does not clean.
  const { memo, ...rest } = invite as Invite;
  const clean = memo === undefined ? null : cleanMemo(memo);
  return { ...rest, hostName: cleanName(invite.hostName, "A field agent"), ...(clean ? { memo: clean } : {}) };
}

/** A postcard's meta, seat and match agree with what a postcard can be: null when any of them does not fit. */
function validPostcard(saved: SavedSession, extra: { m?: unknown; t?: unknown } | null): Postcard | null {
  const meta = (extra?.m && typeof extra.m === "object" ? extra.m : {}) as Partial<Record<keyof FriendMeta, unknown>>;
  const event = (saved.setup.event ?? {}) as { kind?: unknown; id?: unknown };
  const fits = (extra?.t === 0 || extra?.t === 1) && FRIEND_KINDS.has(meta.kind) && isDuelId(meta.id) && isOrders(meta.orders)
    && event.kind === meta.kind && (event.id === undefined || event.id === meta.id);
  if (!fits) return null;
  const names = Array.isArray(meta.names) ? meta.names : [];
  return { saved, to: extra!.t as number, meta: { kind: meta.kind as FriendMeta["kind"], id: meta.id as string, orders: meta.orders as [Orders, Orders], names: [cleanName(names[0], "Player 1"), cleanName(names[1], "Player 2")] } };
}

export const encodeInvite = (invite: Invite) => encodeBlob(INVITE_PREFIX, invite);
/** A friend's invite, or null when the link cannot be opened (cut short, too long, or a field that does not fit). */
export async function decodeInvite(code: string): Promise<Invite | null> {
  return validInvite(await decodeBlob<unknown>(INVITE_PREFIX, code));
}
/**
 * Whether an invite would deal a retired First Printing match (app/play/retired-match.ts): its printing travels with it, and
 * an invite without one was written before editions, so it is First Printing.
 */
export const inviteRetired = (invite: Pick<Invite, "edition">) => (invite.edition ?? LEGACY_EDITION) !== "second-printing";

export const encodePostcard = (card: Postcard) => encodeMatch(POSTCARD_PREFIX, card.saved, { m: card.meta, t: card.to });
/** A postcard, or null when it cannot be opened (a retired First Printing postcard included: see decodePostcardOutcome). */
export async function decodePostcard(code: string): Promise<Postcard | null> {
  const outcome = await decodePostcardOutcome(code);
  return outcome === "retired" ? null : outcome;
}
/** A postcard, "retired" for a First Printing match (app/play/retired-match.ts), or null when it cannot be opened. */
export async function decodePostcardOutcome(code: string): Promise<Postcard | "retired" | null> {
  const decoded = await decodeMatchOutcome<{ m?: unknown; t?: unknown }>(POSTCARD_PREFIX, code);
  if (decoded === "retired") return decoded;
  if (!decoded) return null;
  // A postcard that opens but does not hold a legal match from its game was edited by hand: refused, and reported.
  const postcard = validPostcard(decoded.saved, decoded.extra);
  if (!postcard) reportAudit("audit-postcard-forgery");
  return postcard;
}
