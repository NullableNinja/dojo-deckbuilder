// Whose player records are in use on this browser (app/platform/account-slots.ts): read without loading the account
// slots themselves, so boot code (a result reopened after a reload, app/result/result-return.ts) can tell whether the
// records it kept still belong to the player who is in. Framework-free.
import { saveKey, saveStorage } from "./save-store.ts";

export const SLOT_STATE_KEY = saveKey("paper-fu-slots-v1");

/** `owner`: the account whose records are in use (null: the guest's). `pending`: an account waiting on the guest offer. */
export type SlotState = { owner: string | null; guestOffered: boolean; pending: string | null };

export function readSlotState(): SlotState | null {
  try {
    const value = JSON.parse(saveStorage.getItem(SLOT_STATE_KEY) ?? "null") as (Partial<SlotState> & { version?: unknown }) | null;
    // Anything but a record this module wrote reads as "no slots yet", never as "the guest's records are in use".
    if (!value || typeof value !== "object" || value.version !== 1) return null;
    return { owner: typeof value.owner === "string" ? value.owner : null, guestOffered: value.guestOffered === true, pending: typeof value.pending === "string" ? value.pending : null };
  } catch {
    return null;
  }
}

/** The account whose records are in use: null for the guest, and for a browser that never had slots. */
export const recordsOwner = (): string | null => readSlotState()?.owner ?? null;
