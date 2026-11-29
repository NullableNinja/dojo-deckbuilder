// Matches between friends, with no server. Pass-and-play shares one device. A postcard duel travels as links:
// the invite holds the seed and the host's fighter; every postcard after that holds the whole match so far
// (setup + decisions, see app/replay-code.ts), addressed to the seat that moves next. Anyone can read or edit
// their copy (an open game); the engine replays every move, so a bad postcard simply refuses to open.
import type { EngineGame, EnginePending, SessionSetup } from "./engine-session.ts";
import { decodeBlob, decodeMatch, encodeBlob, encodeMatch } from "./replay-code.ts";
import type { SavedSession } from "./engine-session.ts";

export const INVITE_PREFIX = "PFI1";
export const POSTCARD_PREFIX = "PFP1";
/** Friendlies use the whole catalog and the default table, so neither friend's collection decides the match. */
export const FRIEND_TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[], cardPool: null };

/** "auto": the Department answers my defense windows while I am away (best block). "ask": send me a postcard. */
export type Orders = "auto" | "ask";
export type FriendMeta = { kind: "hotseat" | "postcard"; id: string; names: [string, string]; orders: [Orders, Orders] };
export type Invite = { id: string; seed: number; host: string; hostName: string; hostOrders: Orders; rulesVersion: string };
export type Postcard = { saved: SavedSession; meta: FriendMeta; to: number };

/** Windows a standing order may answer: answering an Attack, a Reaction, a Reversal. Never a turn of their own. */
const WINDOW_KINDS = new Set(["defense", "reaction", "reversal"]);

export const newDuelId = () => Math.random().toString(36).slice(2, 10);
export const cleanName = (name: string, fallback: string) => name.replace(/\s+/g, " ").trim().slice(0, 24) || fallback;

export function friendSetup(input: { seed: number; fighters: [string, string]; rulesVersion: string; id: string; kind: FriendMeta["kind"] }): SessionSetup {
  return { mode: "quick-duel", seed: input.seed, fighters: input.fighters, humanSeats: [0, 1], rulesVersion: input.rulesVersion, table: FRIEND_TABLE, event: { kind: input.kind, id: input.id } };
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
export const decodeInvite = (code: string) => decodeBlob<Invite>(INVITE_PREFIX, code);
export const encodePostcard = (card: Postcard) => encodeMatch(POSTCARD_PREFIX, card.saved, { m: card.meta, t: card.to });
export async function decodePostcard(code: string): Promise<Postcard | null> {
  const decoded = await decodeMatch<{ m: FriendMeta; t: number }>(POSTCARD_PREFIX, code);
  if (!decoded?.extra?.m) return null;
  return { saved: decoded.saved, meta: decoded.extra.m, to: decoded.extra.t };
}
