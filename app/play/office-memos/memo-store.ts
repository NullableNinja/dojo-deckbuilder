// Office Memos on this device (backlog 6): the house memos the player saved, and the memo the next Fight a Friend table
// plays under. A memo is table options plus a scoring goal (engine/table-rules/memo.mjs); everything read back from
// storage or a friend's link is sanitised there, so a hand-edited memo can never set an option Play does not offer.
//
// Applying a memo never adds a rule: on Quick Duel it sets Play's own table switches and house rules (the ddb-field-settings
// record app/play/play-setup.tsx reads), on Fight a Friend it becomes the friendly table (app/play/friend-duel.ts). House
// memos never pay Merit.
import definitionJson from "../../data/game-definition.json" with { type: "json" };
import { sanitizeMemo, MEMO_PRESETS } from "../../../engine/table-rules/memo.mjs";
import { saveKey } from "../../platform/save-manifest.ts";
import { asObject, defineRecord, type RecordStore } from "../../platform/save-record.ts";
import { saveStorage } from "../../platform/save-store.ts";
import { DEFAULT_SETTINGS, type HouseSettings } from "../play-setup-settings.ts";
import { sanitizeQuickDuelHouseRuleIds } from "../house-rules.ts";

export type MemoTable = { tempo?: boolean; locations?: boolean; balancedMarket?: boolean; houseRules?: string[] };
export type HouseMemo = { id: string; title: string; line: string; table: MemoTable; goal?: string; daily?: boolean };
export type MemoBook = { memos: HouseMemo[]; friendMemo: HouseMemo | null };

/** At most this many saved memos: a desk drawer, not an archive. */
export const MEMO_BOOK_LIMIT = 12;
const definition = definitionJson as unknown as { tableOptions: unknown[] };

/** A memo from outside as one Play can seat: the engine's sanitising, then only house rules Quick Duel supports. */
export function cleanMemo(value: unknown): HouseMemo | null {
  const memo = sanitizeMemo(value, definition) as HouseMemo | null;
  if (!memo) return null;
  const houseRules = sanitizeQuickDuelHouseRuleIds(memo.table.houseRules ?? []);
  const table: MemoTable = { ...memo.table };
  if (houseRules.length) table.houseRules = houseRules; else delete table.houseRules;
  return { ...memo, table };
}

const emptyBook = (): MemoBook => ({ memos: [], friendMemo: null });

export const memoBookRecord = defineRecord<MemoBook>({ label: "Office Memos record",
  key: saveKey("paper-fu-office-memos-v1"),
  version: 1,
  empty: emptyBook,
  parse: (value) => {
    const book = asObject(value);
    if (!book) return null;
    const memos = (Array.isArray(book.memos) ? book.memos : []).map(cleanMemo).filter((memo): memo is HouseMemo => Boolean(memo)).slice(0, MEMO_BOOK_LIMIT);
    return { memos, friendMemo: cleanMemo(book.friendMemo) };
  },
});

/** A fresh id for a saved memo: never a preset's, never one already saved. */
export function newMemoId(book: MemoBook, now = Date.now()) {
  const taken = new Set([...MEMO_PRESETS.map((preset: { id: string }) => preset.id), ...book.memos.map((memo) => memo.id)]);
  let id = `house-${now.toString(36)}`;
  for (let n = 2; taken.has(id); n += 1) id = `house-${now.toString(36)}-${n}`;
  return id;
}

/** The book with a memo saved (replacing one with the same id, newest first, at most MEMO_BOOK_LIMIT). */
export function withMemoSaved(book: MemoBook, memo: HouseMemo): MemoBook {
  const clean = cleanMemo(memo);
  if (!clean) return book;
  return { ...book, memos: [clean, ...book.memos.filter((entry) => entry.id !== clean.id)].slice(0, MEMO_BOOK_LIMIT) };
}

export const withMemoRemoved = (book: MemoBook, id: string): MemoBook => ({ ...book, memos: book.memos.filter((memo) => memo.id !== id) });

/**
 * File a changed book. `stored` is false when storage is blocked or full: the caller keeps the book it had and says the
 * memo was not saved, because a book that only lives in this visit would be lost when the sheet closes.
 */
export function fileMemoBook(next: MemoBook, store: RecordStore | null = saveStorage) {
  return { book: next, stored: memoBookRecord.write(next, store) };
}

/** Where "Use for a Quick Duel" goes: Quick Duel itself, never the format Play last remembered. */
export const QUICK_DUEL_ROUTE = { page: "playtest", format: "quick-duel" } as const;

/** Play's settings under a memo: the memo's switches and house rules, every other switch at Quick Duel's default. */
export function settingsWithMemo(settings: HouseSettings, memo: HouseMemo): HouseSettings {
  const { table } = memo;
  return {
    ...settings,
    tempo: table.tempo ?? DEFAULT_SETTINGS.tempo,
    locations: table.locations ?? DEFAULT_SETTINGS.locations,
    balancedMarket: table.balancedMarket ?? DEFAULT_SETTINGS.balancedMarket,
    houseRuleIds: sanitizeQuickDuelHouseRuleIds(table.houseRules ?? []),
  };
}

/** Play's own settings record (app/play/play-setup.tsx reads it when Play opens), read and written as it stores it. */
const fieldSettingsRecord = defineRecord<Record<string, unknown>>({ label: "field settings", key: saveKey("ddb-field-settings"), version: 1, parse: asObject, empty: () => ({}) });

/** Set the Quick Duel table to a memo; every other setting stays. False when storage is blocked. */
export function applyMemoToQuickDuel(memo: HouseMemo, store: RecordStore | null = saveStorage) {
  if (!store) return false;
  const saved = fieldSettingsRecord.read(store);
  const next = settingsWithMemo({ ...DEFAULT_SETTINGS, ...saved } as HouseSettings, memo);
  return fieldSettingsRecord.write({ ...saved, tempo: next.tempo, locations: next.locations, balancedMarket: next.balancedMarket, houseRuleIds: next.houseRuleIds }, store);
}

/** Make a memo the next Fight a Friend table (null: the standard friendly table). */
export const setFriendMemo = (memo: HouseMemo | null) => memoBookRecord.update((book) => ({ ...book, friendMemo: memo ? cleanMemo(memo) : null }));
export const friendMemo = () => memoBookRecord.read().friendMemo;
