// The player's profile on this device: screen name, avatar, accent, density, motion, toast and effect settings, hand
// layout and Design Lab notes. One record (paper-fu-user-profile-v1) with read, write and partial-update helpers; the
// theme lives in theme-choice.ts and is re-exported here.
import { AVATAR_OPTIONS, type AvatarKey } from "./avatar-catalog";
export type { AvatarKey } from "./avatar-catalog";
import { identityFromRecord, type AgentIdentity } from "./agent-identity.ts";
import { newAgentSeed } from "./agent-name.ts";
import { recordName } from "./save-manifest.ts";
import { applyRecords, saveStorage } from "./save-store.ts";
import { readWatched, watchRecord, writeWatched } from "../result/watched-record.ts";

export type AccentKey = "ember" | "crimson" | "hot-pink" | "cobalt" | "brass" | "plum" | "guard";
import type { Theme } from "./theme-choice.ts";
import { HAND_LAYOUTS, type HandLayout } from "../mat/hand-layouts.ts";
import { saveKey } from "./save-manifest.ts";
import { guardUnreadable, isJsonObject } from "./unreadable-saves.ts";
export type { Theme } from "./theme-choice.ts";
export type PreferenceDensity = "roomy" | "tight";
export type ToastDuration = "1800" | "4200" | "9000";
export type EffectIntensity = "quiet" | "standard" | "high";
type DisplayFace = "classic" | "condensed";

type LabProfile = {
  selections: Record<string, number>;
  shortlists: Record<string, number[]>;
  notes: Record<string, string>;
};

/** The screen name, where it came from and its seed (app/platform/agent-identity.ts), then the player's choices. */
type UserPreferences = AgentIdentity & {
  avatar: AvatarKey;
  accent: AccentKey;
  density: PreferenceDensity;
  reducedMotion: boolean;
  toastDuration: ToastDuration;
  effectIntensity: EffectIntensity;
  displayFace: DisplayFace;
  /** How the phone mat lays out the hand (app/mat/hand-layouts.ts): the spotlight unless the player picked another. */
  handLayout: HandLayout;
  /** Whether the player has swiped the phone hand once: until then the mat shows "Swipe to browse" (app/mat/phone-hand-fan.tsx). */
  handSwipeSeen: boolean;
  lab: LabProfile;
};

export type PresentationPreferences = Pick<UserPreferences, "density" | "reducedMotion" | "toastDuration" | "effectIntensity" | "displayFace">;

/** Only the presentation choices. A whole profile cast to this type would still carry the name, avatar and accent. */
export const presentationOf = ({ density, reducedMotion, toastDuration, effectIntensity, displayFace }: UserPreferences): PresentationPreferences =>
  ({ density, reducedMotion, toastDuration, effectIntensity, displayFace });

export const USER_PREFERENCES_STORAGE_KEY = saveKey("paper-fu-user-profile-v1");
const LEGACY_LAB_STORAGE_KEY = saveKey("paper-fu-design-lab-v2");
export { THEME_STORAGE_KEY } from "./theme-choice.ts";

/* Browser chrome colour per theme: the light header's --pf-surface-raised and the dark --pf-canvas-deep. index.html sets
   the same values before first paint; tests/shell/theme-tokens.test.mjs keeps all three in step with app/ui/globals.css. */
const THEME_COLORS: Record<Theme, string> = {
  light: "#fffaf0",
  dark: "#181a1e",
};

export { LEGACY_THEME_STORAGE_KEY, migrateThemeChoice, readInitialTheme, resolveTheme, saveThemeChoice, storedThemeChoice, watchThemeChoice, type ThemeChoice } from "./theme-choice.ts";

export const applyThemeToDocument = (theme: Theme) => {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  // Both per-scheme tags follow the theme the player picked (index.html sets them the same way before first paint).
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => { meta.content = THEME_COLORS[theme]; });
};

export const ACCENT_OPTIONS: Array<{ id: AccentKey; label: string; shortLabel: string; description: string }> = [
  { id: "ember", label: "Ember", shortLabel: "HIYAH! red", description: "The original action stamp. Warm, loud, and certified." },
  { id: "crimson", label: "Crimson", shortLabel: "Deep red", description: "A clear, cool red for action and emphasis." },
  { id: "hot-pink", label: "Hot Pink", shortLabel: "Electric pink", description: "A bright, unapologetic pop of dojo energy." },
  { id: "cobalt", label: "Cobalt", shortLabel: "Ink blue", description: "A colder, official filing with extra authority." },
  { id: "brass", label: "Brass", shortLabel: "Victory gold", description: "For users who want every click to feel promoted." },
  { id: "plum", label: "Plum", shortLabel: "Rival purple", description: "A sly alternate palette for questionable technique." },
  { id: "guard", label: "Guard", shortLabel: "Safety teal", description: "Calm on the surface. Still capable of a counter." },
];

export { AVATAR_OPTIONS } from "./avatar-catalog";

/** Every choice's default. A profile's name is dealt from its own seed instead (app/platform/agent-name.ts). */
export const DEFAULT_USER_PREFERENCES: Omit<UserPreferences, keyof AgentIdentity> = {
  avatar: "honorable-trash-panda",
  accent: "ember",
  density: "roomy",
  reducedMotion: false,
  toastDuration: "4200",
  effectIntensity: "standard",
  displayFace: "classic",
  handLayout: "spotlight",
  handSwipeSeen: false,
  lab: { selections: {}, shortlists: {}, notes: {} },
};

const isAccent = (value: unknown): value is AccentKey => ACCENT_OPTIONS.some((option) => option.id === value);
const isAvatar = (value: unknown): value is AvatarKey => AVATAR_OPTIONS.some((option) => option.id === value);
const isDensity = (value: unknown): value is PreferenceDensity => value === "roomy" || value === "tight";
const isToastDuration = (value: unknown): value is ToastDuration => value === "1800" || value === "4200" || value === "9000";
const isEffectIntensity = (value: unknown): value is EffectIntensity => value === "quiet" || value === "standard" || value === "high";
const isDisplayFace = (value: unknown): value is DisplayFace => value === "classic" || value === "condensed";
const isHandLayout = (value: unknown): value is HandLayout => HAND_LAYOUTS.includes(value as HandLayout);
const recordNumbers = (value: unknown) => typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value).filter(([, entry]) => typeof entry === "number")) as Record<string, number> : {};
const recordNumberLists = (value: unknown) => typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value).filter(([, entry]) => Array.isArray(entry)).map(([key, entry]) => [key, (entry as unknown[]).filter((item): item is number => typeof item === "number")])) as Record<string, number[]> : {};
const recordStrings = (value: unknown) => typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value).filter(([, entry]) => typeof entry === "string")) as Record<string, string> : {};

const readJson = (key: string): Record<string, unknown> => {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(readWatched(key) ?? "{}");
    return typeof parsed === "object" && parsed !== null ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
};

// A profile with no seed yet is dealt one per visit, so every read in the visit agrees until `settleUserProfile` files it.
let visitSeed: number | null = null;
const seedForNewProfile = () => (visitSeed ??= newAgentSeed());

export const readUserPreferences = (): UserPreferences => {
  const saved = readJson(USER_PREFERENCES_STORAGE_KEY);
  const legacy = readJson(LEGACY_LAB_STORAGE_KEY);
  const savedLab = typeof saved.lab === "object" && saved.lab !== null ? saved.lab as Record<string, unknown> : {};
  const legacySettings = typeof legacy.settings === "object" && legacy.settings !== null ? legacy.settings as Record<string, unknown> : {};
  const lab: LabProfile = {
    selections: { ...recordNumbers(legacy.selections), ...recordNumbers(savedLab.selections) },
    shortlists: { ...recordNumberLists(legacy.shortlists), ...recordNumberLists(savedLab.shortlists) },
    notes: { ...recordStrings(legacy.notes), ...recordStrings(savedLab.notes) },
  };
  return {
    ...identityFromRecord(saved, seedForNewProfile()),
    avatar: isAvatar(saved.avatar) ? saved.avatar : DEFAULT_USER_PREFERENCES.avatar,
    accent: isAccent(saved.accent) ? saved.accent : DEFAULT_USER_PREFERENCES.accent,
    density: isDensity(saved.density) ? saved.density : isDensity(legacySettings.density) ? legacySettings.density : DEFAULT_USER_PREFERENCES.density,
    reducedMotion: typeof saved.reducedMotion === "boolean" ? saved.reducedMotion : typeof legacySettings.reducedMotion === "boolean" ? legacySettings.reducedMotion : DEFAULT_USER_PREFERENCES.reducedMotion,
    toastDuration: isToastDuration(saved.toastDuration) ? saved.toastDuration : isToastDuration(legacySettings.toastDuration) ? legacySettings.toastDuration : DEFAULT_USER_PREFERENCES.toastDuration,
    effectIntensity: isEffectIntensity(saved.effectIntensity) ? saved.effectIntensity : isEffectIntensity(legacySettings.effectIntensity) ? legacySettings.effectIntensity : DEFAULT_USER_PREFERENCES.effectIntensity,
    displayFace: isDisplayFace(saved.displayFace) ? saved.displayFace : DEFAULT_USER_PREFERENCES.displayFace,
    handLayout: isHandLayout(saved.handLayout) ? saved.handLayout : DEFAULT_USER_PREFERENCES.handLayout,
    handSwipeSeen: saved.handSwipeSeen === true,
    lab,
  };
};

/** The stored profile's text, for a page that shows it live (it changes whenever the profile does). */
export const readUserProfileText = () => readWatched(USER_PREFERENCES_STORAGE_KEY);
/** Hear every change to the profile: this tab's choices, a cloud merge, another tab. Returns the unsubscribe function. */
export const watchUserProfile = (listener: () => void) => watchRecord(USER_PREFERENCES_STORAGE_KEY, listener);

/**
 * Save the profile. An unchanged profile is not written again, so it keeps the change time of the player's last choice.
 * Storage blocked or full: the profile is held for this visit.
 */
export const writeUserPreferences = (preferences: UserPreferences) => {
  if (typeof window === "undefined") return;
  const text = JSON.stringify(preferences);
  if (readWatched(USER_PREFERENCES_STORAGE_KEY) === text) return;
  guardUnreadable(saveStorage, USER_PREFERENCES_STORAGE_KEY, "preferences", isJsonObject); // a setting: kept quietly, not announced
  writeWatched(USER_PREFERENCES_STORAGE_KEY, text);
};

/**
 * File the profile in its current shape before any page reads it: a new profile gets its generated name and seed, an
 * older one its identity. This is not a choice the player made, so the record keeps the change time it had (none for
 * a new profile): a name the player filed on another device still wins when the saves meet (app/platform/cloud-sync.ts).
 */
export function settleUserProfile() {
  if (typeof window === "undefined") return;
  const text = JSON.stringify(readUserPreferences());
  if (saveStorage.getItem(USER_PREFERENCES_STORAGE_KEY) === text) return;
  applyRecords({ [recordName(USER_PREFERENCES_STORAGE_KEY)!]: text });
}

/**
 * File the player's choice: only the fields given change, over the profile as stored now. Pass only what the player
 * just chose, never a copy of the profile read earlier: its other fields would undo whatever was filed since.
 */
export const updateUserPreferences = (update: Partial<Omit<UserPreferences, "lab">> & { lab?: Partial<LabProfile> }) => {
  const current = readUserPreferences();
  const next: UserPreferences = {
    ...current,
    ...update,
    lab: update.lab ? {
      selections: { ...current.lab.selections, ...(update.lab.selections ?? {}) },
      shortlists: { ...current.lab.shortlists, ...(update.lab.shortlists ?? {}) },
      notes: { ...current.lab.notes, ...(update.lab.notes ?? {}) },
    } : current.lab,
  };
  writeUserPreferences(next);
  return next;
};

export const replaceUserLab = (lab: LabProfile) => {
  const current = readUserPreferences();
  const next = { ...current, lab };
  writeUserPreferences(next);
  return next;
};

