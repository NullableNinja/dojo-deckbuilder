// Account slots: one browser, several players, no silent merges between accounts.
//
// The records in use always sit under their normal keys, so every page reads them as before. What changes is whose
// they are. Each account that signs in on this browser, and the guest (no account), keeps its own player records
// (app/platform/save-manifest.ts, `movesWithPlayer`: the career, every mode's progress, the agent profile, matches in progress).
// While another player is in, those records wait in one stash per player: `paper-fu-slot-v1.<account id>` or
// `paper-fu-slot-v1.guest`, with their change times. Device records (the theme, sound, layouts, the device's
// bookkeeping and the sign-in tokens) never move.
//
//   - Signing in as an account puts the records in use away under their owner and brings the account's own stash back
//     (or nothing: the account starts from its cloud save, or fresh). The previous player's records are never merged.
//   - Signing out puts the account's records away (unsynced progress comes back when it signs in again) and brings the
//     guest's back. Deleting the account drops its records and its stash.
//   - The guest's progress is offered once, to the first account that signs in: Yes keeps it in use, so the first sync
//     merges it into the account (as before slots); No puts it away as the guest's.
//   - A device signed in before slots existed (no `paper-fu-slots-v1` yet, a kept session) adopts its records as that
//     account's, so nothing moves and nothing is lost. Records whose owner was never written down (a sign-out that
//     could not write anything) belong to the last account the device noted (`cloud-sync-v1`), never to the guest:
//     only progress from a browser that was never signed in is offered.
//
// Framework-free and synchronous: it works through the storage adapter, which Node tests point at a memory store. The
// caller reloads the page after a switch, because every page keeps the records it read in memory. A stash is read back
// before anything is removed, and a switch that cannot finish (storage full) puts the records in use back.
import { movesWithPlayer } from "./save-manifest.ts";
import { applyRecords, listRecords, readStamps, saveKey, saveStorage, type SaveStamps } from "./save-store.ts";

export const GUEST = "guest";
const STATE = saveKey("paper-fu-slots-v1");
const CAREER = saveKey("paper-fu-career-v1");
/** The record that keeps a player's stash while another player is in. */
export const slotKey = (player: string) => saveKey(`paper-fu-slot-v1.${player}`);

/** `owner`: the account whose records are in use (null: the guest's). `pending`: an account waiting on the guest offer. */
export type SlotState = { owner: string | null; guestOffered: boolean; pending: string | null };
type Stash = { records: Record<string, string>; stamps: SaveStamps };
/** What signing in found: the account's records are in use ("ready"), were just brought in ("switched": reload the
    page), or the guest offer waits for the player's answer ("offer": nothing syncs until then). */
export type Entry = "ready" | "switched" | "offer";

const strings = (value: unknown): Record<string, string> =>
  value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([, text]) => typeof text === "string")) : {};

export function readSlotState(): SlotState | null {
  try {
    const value = JSON.parse(saveStorage.getItem(STATE) ?? "null") as (Partial<SlotState> & { version?: unknown }) | null;
    // Anything but a record this module wrote reads as "no slots yet", never as "the guest's records are in use".
    if (!value || typeof value !== "object" || value.version !== 1) return null;
    return { owner: typeof value.owner === "string" ? value.owner : null, guestOffered: value.guestOffered === true, pending: typeof value.pending === "string" ? value.pending : null };
  } catch {
    return null;
  }
}
const writeState = (state: SlotState) => saveStorage.setItem(STATE, JSON.stringify({ version: 1, ...state }));

function readStash(player: string): Stash | null {
  try {
    const value = JSON.parse(saveStorage.getItem(slotKey(player)) ?? "null") as Partial<Stash> | null;
    return value && typeof value === "object" ? { records: strings(value.records), stamps: strings(value.stamps) } : null;
  } catch {
    return null;
  }
}

/** The player records in use, with their change times. */
function recordsInUse(): Stash {
  const records = Object.fromEntries(Object.entries(listRecords(saveStorage)).filter(([name]) => movesWithPlayer(name)));
  const stamps = readStamps();
  return { records, stamps: Object.fromEntries(Object.keys(records).filter((name) => stamps[name]).map((name) => [name, stamps[name]])) };
}

const clearRecordsInUse = () => { applyRecords(Object.fromEntries(Object.keys(recordsInUse().records).map((name) => [name, null]))); };

/** Put the records in use away under `player`, then clear them. Throws (removing nothing) when the stash won't fit. */
function stash(player: string) {
  const kept = readStash(player), current = recordsInUse();
  // A stash left by a switch that stopped part-way keeps what the records in use no longer hold.
  const text = JSON.stringify({ records: { ...kept?.records, ...current.records }, stamps: { ...kept?.stamps, ...current.stamps } });
  saveStorage.setItem(slotKey(player), text);
  if (saveStorage.getItem(slotKey(player)) !== text) throw new Error("The stash did not read back.");
  clearRecordsInUse();
}

/** Bring `player`'s stash into use, with its change times, then drop the stash. No stash: nothing to bring. */
function unstash(player: string) {
  const kept = readStash(player);
  if (!kept) return;
  const written = applyRecords(kept.records, kept.stamps);
  if (written.length !== Object.keys(kept.records).length) throw new Error("This browser's storage is full.");
  saveStorage.removeItem(slotKey(player));
}

/** Hand the records in use from one player to another. When it cannot finish, `from`'s records are put back. */
function switchPlayers(from: string, to: string) {
  stash(from);
  try {
    unstash(to);
  } catch (error) {
    clearRecordsInUse();
    unstash(from);
    throw error;
  }
}

/**
 * Who the records in use belong to when no owner was written down: the account `cloud-sync-v1` last noted (signing
 * out keeps that note), or, for a device that synced under an older build, "someone": signed in before, account
 * unknown. Null only for a browser that was never signed in. `cloud-sync-v1` is this device's own bookkeeping, never
 * in a save file (app/platform/save-manifest.ts), so a save loaded from another browser never makes this one look signed in.
 */
function lastAccountNoted(): { account: string | null } | null {
  try {
    const noted = JSON.parse(saveStorage.getItem(saveKey("cloud-sync-v1")) ?? "null") as { account?: unknown } | null;
    if (!noted || typeof noted !== "object") return null;
    return { account: typeof noted.account === "string" && noted.account ? noted.account : null };
  } catch {
    return null;
  }
}

/** True when the guest has played: a career with Merit, a result or a pack. A new visitor's career is not progress. */
export function guestHasProgress(): boolean {
  try {
    const data = (JSON.parse(saveStorage.getItem(CAREER) ?? "null") as { data?: { merit?: unknown; receipts?: unknown[]; packHistory?: unknown[] } } | null)?.data;
    return Boolean(data) && (Number(data!.merit) > 0 || Boolean(data!.receipts?.length) || Boolean(data!.packHistory?.length));
  } catch {
    return false;
  }
}

/**
 * The account `account` is signed in here: make its records the ones in use. `signingIn`: the player just finished a
 * sign-in (a device with no slot record then holds a guest's records); otherwise a kept session on a device from
 * before slots, whose records are that account's already.
 */
export function enterAccount(account: string, { signingIn = false } = {}): Entry {
  const state = readSlotState();
  if (!state && !signingIn) { writeState({ owner: account, guestOffered: true, pending: null }); return "ready"; }
  // No owner written down at sign-in: the last account noted owns the records. Signed in before with no account noted
  // (an older build): the records wait as the guest's, never offered and never merged.
  const noted = state ? null : lastAccountNoted();
  const now = state ?? { owner: noted?.account ?? null, guestOffered: noted !== null, pending: null };
  if (!state && now.owner === account) { writeState(now); return "ready"; }
  if (now.owner === account) return "ready";
  if (now.pending === account) return "offer";
  if (now.owner === null && !now.guestOffered && guestHasProgress()) { writeState({ ...now, pending: account }); return "offer"; }
  switchPlayers(now.owner ?? GUEST, account);
  writeState({ owner: account, guestOffered: true, pending: null });
  return "switched";
}

/** The player's answer to "Bring this device's progress into this account?". Returns false when nothing waited. */
export function answerGuestOffer(account: string, bring: boolean): boolean {
  const state = readSlotState();
  if (state?.pending !== account) return false;
  // Yes: the guest's records stay in use and the first sync merges them into the account. No: they wait as the guest's.
  if (!bring) switchPlayers(GUEST, account);
  writeState({ owner: account, guestOffered: true, pending: null });
  return true;
}

/**
 * The account signed out (or the service ended its session): put its records away and bring the guest's back.
 * `account`: the kept session's account, for a device that never recorded an owner. Returns true when records moved.
 */
export function leaveAccount(account: string | null): boolean {
  const state = readSlotState();
  const owner = state ? state.owner : account;
  if (owner === null) {
    if (state?.pending) writeState({ ...state, pending: null });
    return false;
  }
  // The owner is written down first (a small record): if the stash then does not fit, the records stay the account's.
  if (!state) writeState({ owner, guestOffered: true, pending: null });
  switchPlayers(owner, GUEST);
  writeState({ owner: null, guestOffered: true, pending: null });
  return true;
}

/** The account was deleted: its records and its stash leave the device, and the guest's come back. */
export function dropAccount(account: string | null): boolean {
  const state = readSlotState();
  const owner = state ? state.owner : account;
  if (account) saveStorage.removeItem(slotKey(account));
  if (owner === null || (account !== null && owner !== account)) {
    if (state?.pending) writeState({ ...state, pending: null });
    return false;
  }
  clearRecordsInUse();
  unstash(GUEST);
  writeState({ owner: null, guestOffered: true, pending: null });
  return true;
}

/** The account id of the session kept on this device, read before signing out (which removes it). */
export function keptAccountId(): string | null {
  try {
    const id = (JSON.parse(saveStorage.getItem(saveKey("cloud-session-v1")) ?? "null") as { userId?: unknown } | null)?.userId;
    return typeof id === "string" && id ? id : null;
  } catch {
    return null;
  }
}
