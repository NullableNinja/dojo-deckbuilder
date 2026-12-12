// The lighting the player chose (outside UX review, point 7): one record, `paper-fu:paper-fu-theme`, holding
// "light", "dark" or "system" ("follow the device"); no record also follows the device (the default). Choosing the device
// is stored like any other choice, so it carries a change time and travels to the player's other devices (a sync never
// removes a record, so a removed record lost to the cloud's old choice: decision 307). A choice still under the
// pre-Dec-3 bare name is moved over once and the bare record removed, so two records can never disagree.
// Framework-free, for Node tests.
import { saveStorage } from "./save-store.ts";
import { readWatched, watchRecord, writeWatched } from "../result/watched-record.ts";

import { saveKey } from "./save-manifest.ts";
export type Theme = "light" | "dark";
export type ThemeChoice = Theme | "system";

export const THEME_STORAGE_KEY = saveKey("paper-fu-theme");
/** The record kept before Dec 3, without the site prefix (docs/platform-plan.md, cause 1). */
export const LEGACY_THEME_STORAGE_KEY = "paper-fu-theme";

const isTheme = (value: unknown): value is Theme => value === "light" || value === "dark";
const isThemeChoice = (value: unknown): value is ThemeChoice => isTheme(value) || value === "system";
/** The choice a record's text holds; no record (or a broken one) follows the device. */
export const themeChoiceOf = (text: string | null): ThemeChoice => isThemeChoice(text) ? text : "system";

type ThemeStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * Move a pre-Dec-3 choice under the prefixed name (unless a choice is already there, which is newer) and remove the
 * bare record. Returns the player's choice: a theme, or "system" when there is none.
 */
export function migrateThemeChoice(storage: ThemeStore): ThemeChoice {
  let current: string | null = null;
  try {
    current = storage.getItem(THEME_STORAGE_KEY);
    const legacy = storage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacy !== null) {
      if (!isThemeChoice(current) && isTheme(legacy)) { storage.setItem(THEME_STORAGE_KEY, legacy); current = legacy; }
      storage.removeItem(LEGACY_THEME_STORAGE_KEY);
    }
  } catch { /* storage blocked: follow the device */ }
  return themeChoiceOf(current);
}

const systemTheme = (): Theme =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

export const resolveTheme = (choice: ThemeChoice): Theme => choice === "system" ? systemTheme() : choice;

/** The choice this browser holds, after moving any pre-Dec-3 record over. */
const readThemeChoice = (): ThemeChoice => typeof window === "undefined" ? "system" : migrateThemeChoice(saveStorage);

/** The theme to paint now: the player's choice, or the device's when they left it to the device. */
export const readInitialTheme = (): Theme => resolveTheme(readThemeChoice());

/** The choice stored now, without migrating (main.tsx migrates before the first paint). For a page that shows it live. */
export const storedThemeChoice = (): ThemeChoice => themeChoiceOf(readWatched(THEME_STORAGE_KEY));
/** Hear every change to the choice: this tab, a cloud merge, another tab. Returns the unsubscribe function. */
export const watchThemeChoice = (listener: () => void) => watchRecord(THEME_STORAGE_KEY, listener);

/** Remember the player's choice, "system" included. Storage blocked: the choice is held for this visit. */
export function saveThemeChoice(choice: ThemeChoice, storage: ThemeStore = saveStorage) {
  if (storage === saveStorage) { writeWatched(THEME_STORAGE_KEY, choice); return; }
  try { storage.setItem(THEME_STORAGE_KEY, choice); } catch { /* storage blocked: the theme lasts this visit */ }
}
