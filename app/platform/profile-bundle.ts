// The profile bundle: everything this browser keeps for the player in one portable package (career, card stamps and
// foils, Personnel, Kata, Field Test, Living Dojo, banter memory, settings, the Forge binder...). It travels two
// ways: a save file and a transfer code (and QR). Loading a bundle merges the career (nothing is ever removed from it)
// and replaces the rest; a career written by a newer build is never overwritten, a save a newer build made is refused,
// and a page that keeps no career refuses a save rather than dropping its career. The Forge
// binder travels as text (store v3; an older bundle's v1 binder is migrated as it loads). Pictures uploaded to forged
// cards stay on the device they were made on (IndexedDB), so a loaded binder shows their scenes instead. Every record is
// read by its own reader first (app/platform/record-screen.ts): one this build can't read is kept aside, not loaded.
// No account and no server: cloud sync can later upload exactly this package.
import { CAREER_BACKUP_KEY, CAREER_KEY, careerLevel, careerRecordText, careerStore, crc32, parseStoredRecord, pipeBytes, type CareerState } from "../career/career.ts";
import { exportableRecords, saveStorage } from "./save-store.ts";
import { keepAsideBeforeReplace } from "./unreadable-saves.ts";
import { autoStyleRecord, isExported, legacyAutoStyleRecord, recordSpec, SAVE_PREFIX } from "./save-manifest.ts";
import { isNewerCareer } from "./cloud-sync.ts";
import { asObject } from "./save-record.ts";
import { RECORD_MAX_CHARS } from "./record-limits.ts";
import { isRecordText, keepArrivalsAside, unreadableRecords, withoutRecords } from "./record-screen.ts";

export const PREFIX = SAVE_PREFIX;
// What a bundle carries is decided by the record list (app/platform/save-manifest.ts): bookkeeping (the career's own backup,
// change times) and secrets (sign-in tokens) never travel; heavy records (replays, postcards, matches in progress)
// stay in the save file but out of the transfer code.
const CAREER = CAREER_KEY.slice(PREFIX.length);

export type ProfileBundle = { format: "paper-fu-profile"; version: 1; savedAt: string; keys: Record<string, string> };

// ---------- Limits ----------
// A save is untrusted input (a file or a pasted code from anywhere), so its shape and size are checked before anything
// is read into memory or written. Generous for real saves (a long replay archive is well under 1 MB).
export const LIMITS = { fileBytes: 8_000_000, codeChars: 4_000_000, payloadBytes: 8_000_000, records: 200, recordBytes: RECORD_MAX_CHARS };
/** A record name as the site writes them ("paper-fu-career-v1", "ddb-field-match"). */
const KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "length" | "key">;

/**
 * Auto style records kept under their pre-Dec-12 name (`auto-style:<profile>`, where save migration 2 never ran) are
 * filed under the new name, as the migration would: a colon makes the save one no page of the game accepts. A style
 * already kept under the new name wins.
 */
function withAutoStyleNames(records: Record<string, string>): Record<string, string> {
  const legacy = legacyAutoStyleRecord("-").slice(0, -1);
  const renamed: Record<string, string> = {};
  for (const [name, value] of Object.entries(records)) {
    if (!name.startsWith(legacy)) renamed[name] = value;
  }
  for (const [name, value] of Object.entries(records)) {
    if (name.startsWith(legacy)) renamed[autoStyleRecord(name.slice(legacy.length))] ??= value;
  }
  return renamed;
}

export function collectBundle(storage: StorageLike, { light = false } = {}, now = new Date()): ProfileBundle {
  return { format: "paper-fu-profile", version: 1, savedAt: now.toISOString(), keys: withAutoStyleNames(exportableRecords(storage, { light })) };
}

export function isBundle(value: unknown): value is ProfileBundle {
  const bundle = value as ProfileBundle;
  if (!bundle || bundle.format !== "paper-fu-profile" || bundle.version !== 1 || !bundle.keys || typeof bundle.keys !== "object" || Array.isArray(bundle.keys)) return false;
  if (typeof bundle.savedAt !== "string" || !Number.isFinite(Date.parse(bundle.savedAt))) return false;
  const entries = Object.entries(bundle.keys);
  if (entries.length > LIMITS.records) return false;
  let total = 0;
  for (const [key, entry] of entries) {
    if (!KEY_PATTERN.test(key) || !isRecordText(entry)) return false;
    total += entry.length;
  }
  return total <= LIMITS.payloadBytes;
}

/** What a bundle holds, in words, for the confirmation before loading it. */
export function describeBundle(bundle: ProfileBundle) {
  const career = parseStoredRecord(bundle.keys[CAREER]);
  return { savedAt: bundle.savedAt, items: Object.keys(bundle.keys).length, level: career ? careerLevel(career) : null, merit: career?.merit ?? null, wins: career?.stats.wins ?? null };
}

function changeGroup(name: string) {
  if (name === CAREER) return "Career";
  if (name.startsWith("paper-fu-story-") && recordSpec(name)?.policy !== "setting") return "Story Mode";
  if (name === "paper-fu-field-test-v1") return "Corporate Ladder";
  if (name.startsWith("paper-fu-forge-")) return "Card Forge";
  if (name === "ddb-engine-duel" || name === "ddb-field-match") return "Saved matches";
  if (name === "paper-fu-replays-v1" || name === "paper-fu-postcards-v1") return "Replays and postcards";
  return recordSpec(name)?.policy === "setting" ? "Settings" : "Other progress";
}

function inProgress(name: string, raw: string) {
  if (name === "ddb-engine-duel" || name === "ddb-field-match") return true;
  try {
    const record = asObject(JSON.parse(raw));
    if (name === "paper-fu-story-saga-v1") return Boolean(record?.run || record?.parkedRun || Object.keys(asObject(record?.parkedNights) ?? {}).length);
    if (name === "paper-fu-field-test-v1") return asObject(record?.run)?.status === "active";
  } catch { return false; }
  return false;
}

/** Show only records the import will add, merge or replace. Missing bundle records stay on this device. */
export function previewBundle(bundle: ProfileBundle, storage: Pick<Storage, "getItem"> = saveStorage) {
  const groups = new Map<string, { name: string; added: number; replaced: number; merged: number }>();
  const protectedRuns = new Set<string>();
  const unreadable = unreadableRecords(bundle.keys);
  for (const [name, text] of Object.entries(bundle.keys)) {
    if (!isExported(name) || (name !== CAREER && unreadable.includes(name))) continue;
    if (name === CAREER && !parseStoredRecord(text)) continue;
    const previous = storage.getItem(PREFIX + name);
    if (previous === text) continue;
    const group = changeGroup(name);
    const count = groups.get(group) ?? { name: group, added: 0, replaced: 0, merged: 0 };
    groups.set(group, count);
    if (previous === null) count.added += 1;
    else if (name === CAREER) count.merged += 1;
    else {
      count.replaced += 1;
      if (inProgress(name, previous)) protectedRuns.add(group);
    }
  }
  return { groups: [...groups.values()], protectedRuns: [...protectedRuns] };
}

// ---------- Save file ----------

export function saveFileName(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `dojo-deckbuilder-save-${now.getFullYear()}-${month}-${day}.json`;
}
export const bundleToFile = (bundle: ProfileBundle) => JSON.stringify(bundle);
export function bundleFromFile(text: string): ProfileBundle {
  if (text.length > LIMITS.fileBytes) throw new Error("That save file is too large to be a Dojo Deckbuilder save.");
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("That file is not a Dojo Deckbuilder save."); }
  if (!isBundle(parsed)) throw new Error("That file is not a Dojo Deckbuilder save.");
  return parsed;
}

// ---------- Transfer code: PFP1.<z|j>.<base64url>.<crc32> ----------

const canCompress = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";
const toBase64Url = (bytes: Uint8Array) => { let text = ""; for (const byte of bytes) text += String.fromCharCode(byte); return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const fromBase64Url = (code: string) => Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

export async function encodeTransfer(bundle: ProfileBundle) {
  const payload = JSON.stringify(bundle);
  const bytes = new TextEncoder().encode(payload);
  const [mode, body] = canCompress() ? ["z", await pipeBytes(bytes, new CompressionStream("deflate-raw"), Infinity)] : ["j", bytes];
  return `PFP1.${mode}.${toBase64Url(body)}.${crc32(payload)}`;
}
export async function decodeTransfer(code: string): Promise<ProfileBundle> {
  if (code.length > LIMITS.codeChars) throw new Error("That code is too long to be a Dojo Deckbuilder transfer code.");
  const [prefix, mode, body, checksum] = code.trim().replace(/\s+/g, "").split(".");
  if (prefix !== "PFP1" || !body || !checksum || !["z", "j"].includes(mode)) throw new Error("That is not a Dojo Deckbuilder transfer code.");
  let payload: string;
  try { const bytes = fromBase64Url(body); payload = new TextDecoder().decode(mode === "z" ? await pipeBytes(bytes, new DecompressionStream("deflate-raw"), LIMITS.payloadBytes) : bytes); }
  catch { throw new Error("The code is damaged. Copy it again in one piece."); }
  if (crc32(payload) !== checksum) throw new Error("The code failed its checksum. Copy it again in one piece.");
  return bundleFromFile(payload);
}

// ---------- Loading ----------

/** A career a newer build wrote is never overwritten: this page must be updated before a save is loaded into it. */
const NEWER_CAREER = "This browser holds a career from a newer version of Dojo Deckbuilder. Reload the page to update it, then load the save again. Nothing was changed.";
/** A save a newer build made may hold records this page cannot read, so it is refused as a whole, like a newer code. */
const NEWER_SAVE = "This save comes from a newer version of Dojo Deckbuilder. Reload the page to update it, then load the save again. Nothing was changed.";
/** A page that keeps no career cannot take a save's career, so it takes none of the save rather than half of it. */
const NO_CAREER_HERE = {
  unavailable: "This browser is not letting Dojo Deckbuilder store anything right now, so it keeps no career and cannot load a save. Nothing was changed.",
  everything: "This page shows every card unlocked and keeps no career, so the save's career cannot be loaded here. Nothing was changed.",
} as const;

/** Whether the storage a save is loaded into takes writes at all. */
function storageTakesWrites(storage: Pick<Storage, "setItem" | "removeItem">): boolean {
  const probe = "paper-fu-load-probe"; // outside the save prefix: never stamped, synced or announced
  try { storage.setItem(probe, "1"); storage.removeItem(probe); return true; } catch { /* storage blocked or the record unreadable: use the fallback */ return false; }
}

/** Why this save cannot be loaded into this page at all, or null when it can. */
function refusal(bundle: ProfileBundle, storage: Pick<Storage, "setItem" | "removeItem">): string | null {
  const { status } = careerStore.get();
  if (status === "read-only") return NEWER_CAREER;
  if (isNewerCareer(bundle.keys[CAREER])) return NEWER_SAVE;
  if (!storageTakesWrites(storage)) return NO_CAREER_HERE.unavailable;
  if (status === "everything" && bundle.keys[CAREER] !== undefined) return NO_CAREER_HERE.everything;
  return null;
}
type Writes = (readonly [string, string | null])[];

/** Write each record (null removes it). */
function writeAll(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">, writes: Writes) {
  for (const [key, value] of writes) {
    keepAsideBeforeReplace(storage, key);
    if (value === null) storage.removeItem(key); else storage.setItem(key, value);
  }
}

/**
 * The career records a loaded save writes: merged into a working career (its last good copy kept as the backup), or as
 * it is where this browser keeps no career at all.
 */
function careerWrites(incoming: CareerState, text: string, storage: Pick<Storage, "getItem">): Writes {
  const previous = storage.getItem(CAREER_KEY);
  const merged = careerStore.mergedWith(incoming);
  if (!merged) return previous === null ? [[CAREER_KEY, text]] : [];
  const backup: Writes = parseStoredRecord(previous) ? [[CAREER_BACKUP_KEY, previous]] : [];
  return [...backup, [CAREER_KEY, careerRecordText(merged)]];
}

/**
 * Load a bundle into this browser: merge the career (cards, foils, stamps, Merit: the larger of each),
 * replace everything else. The page reloads afterwards so every screen reads the new records.
 */
export async function loadBundle(bundle: ProfileBundle, storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = saveStorage) {
  if (!isBundle(bundle)) throw new Error("That is not a Dojo Deckbuilder save.");
  const refused = refusal(bundle, storage);
  if (refused) throw new Error(refused);
  const incoming = parseStoredRecord(bundle.keys[CAREER]);
  // A save whose career this version can't read is refused whole: loading the rest would look like a load that worked.
  if (bundle.keys[CAREER] !== undefined && !incoming) throw new Error("The career in that save can't be read on this version, so nothing was loaded. Your progress here is unchanged.");
  // The Forge binder's reader (it carries the Forge's rules) loads only when a save is loaded, never with the shell
  // (docs/performance-audit.md).
  const { withBinderV3 } = await import("../forge/forge-binder.ts");
  const arriving = Object.fromEntries(Object.entries(withBinderV3(bundle.keys)).filter(([key]) => key !== CAREER && isExported(key)));
  const unreadable = unreadableRecords(arriving);
  // Staged: remember what each record held, and if any write fails (storage full) put every record back as it was.
  const records: Writes = Object.entries(withoutRecords(arriving, unreadable)).map(([key, value]) => [PREFIX + key, value]);
  const previous: Writes = [...records.map(([key]) => key), CAREER_KEY, CAREER_BACKUP_KEY].map((key) => [key, storage.getItem(key)]);
  try {
    writeAll(storage, records);
    // After the other records: an older career reads which modes the loaded records show it played.
    if (incoming) writeAll(storage, careerWrites(incoming, bundle.keys[CAREER], storage));
  } catch (error) {
    for (const write of previous) { try { writeAll(storage, [write]); } catch { /* best effort */ } }
    throw new Error("This browser ran out of room for that save. Nothing was changed.", { cause: error });
  }
  keepArrivalsAside(arriving, unreadable, storage);
  if (incoming) careerStore.adoptImport();
}
