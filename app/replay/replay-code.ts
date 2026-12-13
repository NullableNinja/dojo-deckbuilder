// Replay codes: a whole match as a short link. The engine is deterministic, so a match is its setup plus its
// decisions, and each decision only needs its position among the moves that were legal at that moment.
// "PFR1.<z|j>.<base64url>" holds { s: setup, i: indices } (deflate-raw when the browser can).
import { currentSetup, EngineSession, type Decision, type EngineAction, type SavedSession, type SessionSetup } from "../mat/engine-session.ts";
import { canCompress, codeWithinLimit, decodeCardSet, encodeCardSet, fromBase64Url, pipeBytes, toBase64Url } from "../career/career.ts";
import { isRetiredSetup } from "../play/retired-match.ts";

export const REPLAY_PREFIX = "PFR1";
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The moves the engine would accept right now: the open choice's options, or the active seat's legal actions. */
function candidates(session: EngineSession): { choice: boolean; ids: string[]; actions: EngineAction[] } {
  const { game } = session;
  game.advanceAutomaticEvents();
  if (game.pendingChoice) return { choice: true, ids: game.pendingChoice.options.map((option) => option.id), actions: [] };
  const actions = game.getLegalActions(game.activePlayer);
  return { choice: false, ids: actions.map((action) => JSON.stringify(action)), actions };
}

/** Each decision as its index among the moves legal at that moment, or null if the match no longer replays. */
export function decisionIndices(saved: SavedSession): number[] | null {
  if (isRetiredSetup(saved.setup)) return null;
  const setup = currentSetup(saved.setup);
  const session = new EngineSession({ ...setup, table: { cardPool: null, ...setup.table } });
  const indices: number[] = [];
  for (const decision of saved.decisions) {
    const { choice, ids } = candidates(session);
    const index = choice === (decision.kind === "choice") ? ids.indexOf(decision.kind === "choice" ? decision.optionId : JSON.stringify(decision.action)) : -1;
    if (index < 0 || !(decision.kind === "choice" ? session.choose(decision.optionId) : session.act(decision.action))) return null;
    indices.push(index);
  }
  return indices;
}

/** The decisions back from their indices, replaying as it goes. Null if an index does not fit the table. */
export function decisionsFromIndices(recorded: SessionSetup, indices: number[]): Decision[] | null {
  // A retired (First Printing) setup is never rebuilt: unstamped, a new session would deal it the Second Printing.
  if (isRetiredSetup(recorded)) return null;
  const setup = currentSetup(recorded);
  const session = new EngineSession({ ...setup, table: { cardPool: null, ...setup.table } });
  for (const index of indices) {
    const { choice, ids, actions } = candidates(session);
    if (index < 0 || index >= ids.length) return null;
    const ok = choice ? session.choose(ids[index]) : session.act(actions[index]);
    if (!ok) return null;
  }
  return session.decisions;
}

const packIndices = (indices: number[]) => indices.map((index) => index < 61 ? DIGITS[index] : `~${index.toString(36)}~`).join("");
const BASE36 = /^[0-9a-z]+$/;
/** The indices back from their text, or null for text no code could hold (an unclosed or empty ~ escape, a stray sign).
 * Each step moves forward, so a crafted code is refused after one pass over it. */
function unpackIndices(text: string): number[] | null {
  const out: number[] = [];
  for (let position = 0; position < text.length; position += 1) {
    if (text[position] === "~") {
      const end = text.indexOf("~", position + 1);
      const digits = end < 0 ? "" : text.slice(position + 1, end);
      if (!BASE36.test(digits)) return null;
      out.push(Number.parseInt(digits, 36));
      position = end;
    } else {
      const index = DIGITS.indexOf(text[position]);
      if (index < 0) return null;
      out.push(index);
    }
  }
  return out;
}

/** The setup with its card pool (often hundreds of IDs) stored as bitsets. */
function packSetup(setup: SessionSetup) {
  const pool = setup.table?.cardPool;
  return { ...setup, table: { ...setup.table, cardPool: pool ? undefined : pool ?? null, ...(pool ? { pool: encodeCardSet(pool) } : {}) } };
}
function unpackSetup(packed: SessionSetup & { table?: { pool?: { bits?: Record<string, string>; loose?: string[] } } }): SessionSetup {
  const { pool, ...table } = packed.table ?? {};
  return { ...packed, table: { ...table, cardPool: pool ? decodeCardSet(pool).sort() : table.cardPool ?? null } };
}

/** Any small JSON object as "<prefix>.<z|j>.<base64url>" (deflate-raw when the browser can). */
export async function encodeBlob(prefix: string, value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const [mode, body] = canCompress() ? ["z", await pipeBytes(bytes, new CompressionStream("deflate-raw"))] : ["j", bytes];
  return `${prefix}.${mode}.${toBase64Url(body)}`;
}

/** A blob from a link anyone can edit: null when it is too long, inflates past the limit or is not JSON (LIMITS). */
export async function decodeBlob<T>(prefix: string, code: string): Promise<T | null> {
  if (!codeWithinLimit(code)) return null;
  try {
    const [found, mode, body] = code.trim().split(".");
    if (found !== prefix || !body) return null;
    const raw = fromBase64Url(body);
    return JSON.parse(new TextDecoder().decode(mode === "z" ? await pipeBytes(raw, new DecompressionStream("deflate-raw")) : raw)) as T;
  } catch {
    return null;
  }
}

/** A match (setup + decisions as indices) plus any extra fields, under a prefix. */
export async function encodeMatch<Extra extends object>(prefix: string, saved: SavedSession, extra?: Extra): Promise<string | null> {
  const indices = decisionIndices(saved);
  return indices ? encodeBlob(prefix, { s: packSetup(saved.setup), i: packIndices(indices), ...(extra ? { x: extra } : {}) }) : null;
}

/** What a match code opens to: the match, "retired" for a First Printing match (app/play/retired-match.ts), or null when
 * the code cannot be read or no longer replays. */
type MatchOutcome<Extra> = { saved: SavedSession; extra: Extra | null } | "retired" | null;

export async function decodeMatchOutcome<Extra extends object>(prefix: string, code: string): Promise<MatchOutcome<Extra>> {
  const parsed = await decodeBlob<{ s: SessionSetup; i: string; x?: Extra }>(prefix, code);
  if (!parsed?.s || typeof parsed.s !== "object") return null;
  try {
    const setup = unpackSetup(parsed.s);
    if (isRetiredSetup(setup)) return "retired";
    const indices = unpackIndices(parsed.i ?? "");
    const decisions = indices && decisionsFromIndices(setup, indices);
    return decisions ? { saved: { format: 1, setup, decisions }, extra: parsed.x ?? null } : null;
  } catch {
    return null;
  }
}

/** The match a code holds, or null (a retired match included: use decodeMatchOutcome to tell them apart). */
async function decodeMatch<Extra extends object>(prefix: string, code: string): Promise<{ saved: SavedSession; extra: Extra | null } | null> {
  const outcome = await decodeMatchOutcome<Extra>(prefix, code);
  return outcome === "retired" ? null : outcome;
}

/** Whether a match code (a replay, a postcard; its prefix is its own) holds a retired First Printing match. Only the
 * setup is read, so a long match is not replayed to find out. */
export async function matchCodeRetired(code: string): Promise<boolean> {
  const prefix = code.trim().split(".")[0] ?? "";
  const parsed = await decodeBlob<{ s?: SessionSetup }>(prefix, code);
  if (!parsed?.s || typeof parsed.s !== "object") return false;
  try { return isRetiredSetup(unpackSetup(parsed.s)); } catch { return false; }
}

export const encodeReplay = (saved: SavedSession) => encodeMatch(REPLAY_PREFIX, saved);
export async function decodeReplay(code: string): Promise<SavedSession | null> {
  return (await decodeMatch(REPLAY_PREFIX, code))?.saved ?? null;
}
/** A replay code's match, "retired" for a First Printing match, or null for a code that cannot be read. */
export async function decodeReplayOutcome(code: string): Promise<SavedSession | "retired" | null> {
  const outcome = await decodeMatchOutcome(REPLAY_PREFIX, code);
  return outcome === "retired" ? outcome : outcome?.saved ?? null;
}
