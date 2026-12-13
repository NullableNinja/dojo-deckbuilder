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

export const INVITE_PREFIX = "PFI1";
export const POSTCARD_PREFIX = "PFP1";
/** Friendlies use the whole catalog and the default table, so neither friend's collection decides the match. */
export const FRIEND_TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[], cardPool: null };

/** The friendly table, with the Escalate to HR house rule (engine/table-rules/stakes.mjs) when the friends chose it. */
export const ESCALATE_HOUSE_RULE = "escalate";
export const friendTable = (escalate = false) => ({ ...FRIEND_TABLE, houseRules: escalate ? [ESCALATE_HOUSE_RULE] : [] });
/** The friendly table under a house memo (app/play/office-memos): the memo's switches and house rules over the friendly ones. */
export const memoFriendTable = (memo: HouseMemo) => tableWithMemo(FRIEND_TABLE, memo) as typeof FRIEND_TABLE;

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

/** A standing order's answer for an absent friend's defense window, or null when they must decide themselves. */
export function standingAnswer(pending: EnginePending, absentSeat: number, orders: [Orders, Orders], best: (pending: EnginePending) => string): string | null {
  if (pending.playerId !== absentSeat || orders[absentSeat] !== "auto" || !WINDOW_KINDS.has(pending.kind)) return null;
  return best(pending);
}

export const encodeInvite = (invite: Invite) => encodeBlob(INVITE_PREFIX, invite);
/** A friend's invite. Their name and house memo arrive from a link anyone can edit, so both are cleaned like typed ones. */
export async function decodeInvite(code: string): Promise<Invite | null> {
  const invite = await decodeBlob<Invite>(INVITE_PREFIX, code);
  if (!invite) return null;
  const { memo, ...rest } = invite;
  const clean = memo === undefined ? null : cleanMemo(memo);
  return { ...rest, hostName: cleanName(invite.hostName, "A field agent"), ...(clean ? { memo: clean } : {}) };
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
  const decoded = await decodeMatchOutcome<{ m: FriendMeta; t: number }>(POSTCARD_PREFIX, code);
  if (decoded === "retired") return decoded;
  if (!decoded?.extra?.m) return null;
  const names = Array.isArray(decoded.extra.m.names) ? decoded.extra.m.names : [];
  const meta: FriendMeta = { ...decoded.extra.m, names: [cleanName(names[0], "Player 1"), cleanName(names[1], "Player 2")] };
  return { saved: decoded.saved, meta, to: decoded.extra.t };
}
