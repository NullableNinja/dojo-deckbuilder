// Cloud sync rules (docs/platform-plan.md, section 2.2). Pure: the service is behind `CloudBackend`, so the rules are
// tested with a fake one and the Supabase module stays a thin wrapper.
//
//   - Only synced records travel (app/platform/save-manifest.ts: the career, progress and settings). Matches in progress, the
//     device's layout, bookkeeping and sign-in tokens never leave the device. Heavy records (replays, postcards) stay
//     in the save file so the cloud copy stays small.
//   - The career is merged with the career merge: the larger of each counter, the union of cards, foils and stamps.
//     The cloud copy is the base, so every device ends up with the same career id. The wallet merges by its ledger,
//     booked to this device's ledger source, which never travels in the record.
//   - Every other record: the copy changed most recently wins (each record has its own change time); a tie goes to
//     the cloud's copy. A record whose manifest entry names a merge keeps both copies' entries instead: a list of
//     strings by union, the Workshop's grants and spends each by its own id (save-manifest.ts `merge`).
//   - Nothing is removed by a sync. A record this build does not know (a newer build's) travels on untouched.
//   - A career written by a newer build is never merged or replaced here: this build stops syncing until it is updated.
//   - Writes say which revision they last saw; if another device wrote in between, download, merge and try again.
//   - Before anything is sent, the save is checked against the database's own rules (app/platform/cloud-save-rules.ts). A
//     record whose name the database refuses stays on the device instead of blocking the whole save.
//   - Before the merge, every record is read by its own reader (app/platform/record-screen.ts). A cloud record this build
//     can't read is kept aside on this device and never merged (the device's copy stays, and the next upload replaces
//     it); a device record it can't read is never uploaded.
//   - A merged record this device has no room to write is told through the same kept-aside notice, and the sync ends as
//     "device-full" rather than up to date, so the next sync writes it again.
import { CAREER_KEY, canonicalCareer, careerRecordText, crc32, economy, parseStoredRecord } from "../career/career.ts";
import { CAREER_SCHEMA } from "../../engine/economy/collection.mjs";
import { isHeavy, isSynced, recordName, recordSpec, type KeyedMerge } from "./save-manifest.ts";
import { stampOf, type SaveStamps } from "./save-store.ts";
import { softFailure } from "./soft-failure.ts";
import { CLOUD_RECORD_NAME, CLOUD_SAVE_MAX_BYTES, cloudSaveProblem } from "./cloud-save-rules.ts";
import { isRecordText, keepArrivalsAside, tellArrivalsNotStored, unreadableRecords, withoutRecords } from "./record-screen.ts";

export type CloudSave = { format: "paper-fu-profile"; version: 1; savedAt: string; keys: Record<string, string>; stamps: SaveStamps };
export type CloudRow = { save: CloudSave; revision: number; updatedAt: string };
export type StoreFailure = "conflict" | "rate-limited" | "too-large" | "offline" | "signed-out" | "refused" | "outdated";
/** `problem`: what was wrong, in plain words, when the site knows (app/platform/cloud-save-rules.ts). */
export type StoreResult = { ok: true; row: CloudRow } | { ok: false; reason: StoreFailure; problem?: string };

/** The service, as sync sees it: one row per signed-in player. */
export interface CloudBackend {
  /** The row, or null when there is none. `save` is untrusted: a row this build cannot read still has its revision. */
  load(): Promise<(Omit<CloudRow, "save"> & { save: unknown }) | null>;
  /** Write `save` if the row is still at `expectedRevision` (0: no row yet). */
  store(save: CloudSave, expectedRevision: number): Promise<StoreResult>;
}

/** The largest cloud save accepted, in bytes as the database counts them (app/platform/cloud-save-rules.ts). */
export const CLOUD_SAVE_LIMIT = CLOUD_SAVE_MAX_BYTES;
const CAREER = recordName(CAREER_KEY)!;
/** Synced, not heavy, and named the way the database accepts (a stray name never blocks the rest of the save). */
export const travelsToCloud = (name: string) => isSynced(name) && !isHeavy(name) && CLOUD_RECORD_NAME.test(name);

/** The part of this device's save that goes to the cloud. */
export function cloudSaveOf(records: Record<string, string>, stamps: SaveStamps, now = new Date()): CloudSave {
  const keys = Object.fromEntries(Object.entries(records).filter(([name]) => travelsToCloud(name)));
  const kept = Object.fromEntries(Object.keys(keys).filter((name) => stamps[name]).map((name) => [name, stamps[name]]));
  return { format: "paper-fu-profile", version: 1, savedAt: now.toISOString(), keys, stamps: kept };
}

/** The save envelope's version this build writes and reads. */
export const CLOUD_SAVE_VERSION = 1;

/**
 * A cloud row in a newer envelope than this build's: it is never overwritten here (this build may not understand it);
 * the sync stops as "outdated" until the page is reloaded onto the newer build. An unreadable row of this version or
 * an older one may still be replaced.
 */
function isNewerCloudSave(value: unknown): boolean {
  const save = value as { format?: unknown; version?: unknown } | null;
  return Boolean(save) && typeof save === "object" && save!.format === "paper-fu-profile" && typeof save!.version === "number" && save!.version > CLOUD_SAVE_VERSION;
}

/** A cloud save is untrusted input too: the shape the database enforces, checked again on the way in. */
export function isCloudSave(value: unknown): value is CloudSave {
  const save = value as CloudSave;
  if (!save || save.format !== "paper-fu-profile" || save.version !== 1 || typeof save.savedAt !== "string") return false;
  if (!save.keys || typeof save.keys !== "object" || Array.isArray(save.keys)) return false;
  if (!Object.values(save.keys).every(isRecordText)) return false;
  const stamps = save.stamps ?? {};
  return typeof stamps === "object" && !Array.isArray(stamps) && Object.values(stamps).every((entry) => typeof entry === "string");
}

const later = (left: string, right: string) => (Date.parse(left) >= Date.parse(right) ? left : right);

/** True for an intact career record whose schema is newer than this build (or the build schema given) reads. */
export function isNewerCareer(text: string | undefined, buildSchema: number = CAREER_SCHEMA): boolean {
  try {
    const record = JSON.parse(text ?? "null") as { checksum?: string; data?: { schema?: unknown } } | null;
    return Boolean(record?.data) && record!.checksum === crc32(JSON.stringify(record!.data)) && Number(record!.data!.schema) > buildSchema;
  } catch { return false; }
}

/**
 * Merge two career records. Either may be missing or unreadable; the readable one wins then. A newer build's career
 * always stays. `ledgerSource`: this device's wallet ledger source, which anything the merge itself pays is booked to.
 */
export function mergeCareerRecords(local: string | undefined, remote: string | undefined, ledgerSource?: string): string | undefined {
  if (isNewerCareer(remote)) return remote;
  if (isNewerCareer(local)) return local;
  const mine = parseStoredRecord(local), theirs = parseStoredRecord(remote);
  if (!mine || !theirs) return theirs ? remote : mine ? local : remote ?? local;
  const merged = careerRecordText(economy.mergeCareers(theirs, mine, { source: ledgerSource }));
  // Nothing new on this device: keep the cloud's record exactly, so an unchanged career is never uploaded again.
  return merged === careerRecordText(theirs) ? remote : merged;
}

/** A record name this build has never heard of (a newer build's record). */
const unknownRecord = (name: string) => recordSpec(name) === null;

/** Two copies of a list record as one sorted list holding both, or null when either is not a list of strings. */
function unionOf(left: string, right: string): string | null {
  try {
    const [a, b] = [JSON.parse(left), JSON.parse(right)] as unknown[];
    const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === "string");
    return strings(a) && strings(b) ? JSON.stringify([...new Set([...a, ...b])].sort()) : null;
  } catch (error) { softFailure("cloud-union-record", error); return null; }
}

type RecordObject = Record<string, unknown>;
const isRecordObject = (value: unknown): value is RecordObject => Boolean(value) && typeof value === "object" && !Array.isArray(value);
/** An entry's own id: the values of the fields that name it. */
const entryId = (entry: unknown, fields: readonly string[]) => JSON.stringify(fields.map((field) => (isRecordObject(entry) ? entry[field] : undefined)));

/**
 * Two copies of a record whose lists merge by their entries' own ids (save-manifest.ts KeyedMerge), or null when
 * either is not an object. `newer` is the copy newest-wins would keep: its fields and entries come first, and the
 * older copy adds the entries it alone holds and the map keys it alone holds. Merging the result again adds nothing.
 */
function keyedMergeOf(newer: string, older: string, { entriesBy, tombstones }: KeyedMerge): string | null {
  try {
    const [kept, other] = [JSON.parse(newer), JSON.parse(older)] as unknown[];
    if (!isRecordObject(kept) || !isRecordObject(other)) return null;
    const united = unitedRecord(kept, other, entriesBy);
    if (!tombstones) return JSON.stringify(united);
    // Each copy loses what either took back before the union, so a later entry with the same id (bought again after
    // the return) is never deduplicated away in favour of the copy that was taken back.
    const clear = (record: RecordObject) => withoutTakenBack(record, united[tombstones.list], entriesBy[tombstones.removes] ?? [], tombstones);
    return JSON.stringify(unitedRecord(clear(kept), clear(other), entriesBy));
  } catch (error) { softFailure("cloud-keyed-record", error); return null; }
}

/** Both copies as one: each named list unioned by entry id (the newer copy's first), maps keyed both ways, the rest the newer's. */
function unitedRecord(kept: RecordObject, other: RecordObject, entriesBy: KeyedMerge["entriesBy"]): RecordObject {
  const merged: RecordObject = { ...other, ...kept };
  for (const field of Object.keys(merged)) {
    const fields = entriesBy[field];
    const [first, second] = [kept[field], other[field]];
    if (fields && Array.isArray(first) && Array.isArray(second)) {
      const held = new Set(first.map((entry) => entryId(entry, fields)));
      merged[field] = [...first, ...second.filter((entry) => !held.has(entryId(entry, fields)))];
    } else if (!fields && isRecordObject(first) && isRecordObject(second)) merged[field] = { ...second, ...first };
  }
  return merged;
}

/** `record` less each entry of `removes` that a tombstone in `taken` of the same id, no earlier by `until`, took back. */
function withoutTakenBack(record: RecordObject, taken: unknown, fields: readonly string[], { removes, until }: NonNullable<KeyedMerge["tombstones"]>): RecordObject {
  const entries = record[removes];
  if (!Array.isArray(taken) || !Array.isArray(entries) || !taken.length) return record;
  const timeOf = (entry: unknown) => Date.parse(String(isRecordObject(entry) ? entry[until] : ""));
  const latest = new Map<string, number>();
  for (const tombstone of taken) {
    const id = entryId(tombstone, fields);
    latest.set(id, Math.max(latest.get(id) ?? -Infinity, timeOf(tombstone)));
  }
  const takenBack = (entry: unknown) => { const time = latest.get(entryId(entry, fields)); return time !== undefined && !(timeOf(entry) > time); };
  return { ...record, [removes]: entries.filter((entry) => !takenBack(entry)) };
}

/** The merge a record's manifest entry names, or null to keep the newer copy whole. */
function recordMergeOf(name: string, newer: string, older: string): string | null {
  const rule = recordSpec(name)?.merge;
  if (rule === "union") return unionOf(newer, older);
  return rule ? keyedMergeOf(newer, older, rule) : null;
}

/** Merge this device's save with the cloud's, record by record. Nothing is removed. */
export function mergeSaves(local: CloudSave, remote: CloudSave | null, now = new Date(), ledgerSource?: string): CloudSave {
  if (!remote) return { ...local, savedAt: now.toISOString() };
  const keys: Record<string, string> = {}, stamps: SaveStamps = {};
  for (const name of Object.keys(remote.keys).filter(unknownRecord)) {
    keys[name] = remote.keys[name];
    if (remote.stamps?.[name]) stamps[name] = remote.stamps[name];
  }
  const names = new Set([...Object.keys(local.keys), ...Object.keys(remote.keys)].filter(travelsToCloud));
  for (const name of names) {
    const mine = local.keys[name], theirs = remote.keys[name];
    const mineAt = stampOf(local.stamps, name), theirsAt = stampOf(remote.stamps, name);
    if (name === CAREER) keys[name] = mergeCareerRecords(mine, theirs, ledgerSource)!;
    else if (mine === undefined) keys[name] = theirs;
    else if (theirs === undefined) keys[name] = mine;
    else {
      // A tie (two copies with no change time) goes to the cloud's copy, so every device settles on the same one
      // instead of each keeping its own and the cloud flipping between them.
      const [newer, older] = Date.parse(theirsAt) >= Date.parse(mineAt) ? [theirs, mine] : [mine, theirs];
      keys[name] = recordMergeOf(name, newer, older) ?? newer;
    }
    stamps[name] = later(mineAt, theirsAt);
  }
  return { format: "paper-fu-profile", version: 1, savedAt: now.toISOString(), keys, stamps };
}

/** A value's JSON with every object's keys in order, so two careers holding the same progress read the same. */
const orderedJson = (value: unknown): string => JSON.stringify(value, (_key, entry: unknown) => (
  entry && typeof entry === "object" && !Array.isArray(entry) ? Object.fromEntries(Object.entries(entry).sort(([left], [right]) => left.localeCompare(right))) : entry));

/**
 * What a career record holds, whatever form it was written in: its canonical career (every default filled, the key
 * order ignored). A newer build's or an unreadable record is its own text.
 */
function careerContent(text: string | undefined, ledgerSource?: string): string | undefined {
  if (text === undefined || isNewerCareer(text)) return text;
  const state = parseStoredRecord(text);
  if (!state) return text;
  try { return orderedJson(canonicalCareer(state, ledgerSource)); } catch (error) { softFailure("career-content", error); return text; }
}

/** Two career records holding the same progress, however each is spelled (defaults filled in, keys in another order). */
export const sameCareer = (left: string | undefined, right: string | undefined, ledgerSource?: string) => sameRecord(CAREER, left, right, ledgerSource);

/** Two copies of a record hold the same progress: the career by its content, any other record by its text. */
export function sameRecord(name: string, left: string | undefined, right: string | undefined, ledgerSource?: string): boolean {
  if (left === right) return true;
  return name === CAREER && careerContent(left, ledgerSource) === careerContent(right, ledgerSource);
}

/**
 * Records the device must write to hold the merged save (only the ones this build syncs). A record that holds what the
 * device already has is left alone: only progress that really came from the cloud is written and reported.
 */
function recordsToApply(local: Record<string, string>, merged: CloudSave, ledgerSource?: string): Record<string, string> {
  return Object.fromEntries(Object.entries(merged.keys).filter(([name, value]) => travelsToCloud(name) && !sameRecord(name, local[name], value, ledgerSource)));
}

/** The records that would travel which their own reader can't read. */
const unreadableTravellers = (records: Record<string, string>) => unreadableRecords(Object.fromEntries(Object.entries(records).filter(([name]) => travelsToCloud(name))));

/** The cloud's save without the records this build can't read (nor their change times), and those records' names. */
function readableCloudSave(save: CloudSave | null): { readable: CloudSave | null; unreadable: string[] } {
  const unreadable = save ? unreadableTravellers(save.keys) : [];
  if (!save || !unreadable.length) return { readable: save, unreadable };
  return { readable: { ...save, keys: withoutRecords(save.keys, unreadable), stamps: withoutRecords(save.stamps ?? {}, unreadable) }, unreadable };
}

/** A thrown failure in the sync's words: the service saying the player is signed out, or else no connection. */
const thrownFailure = (error: unknown): StoreFailure => ((error as { kind?: unknown } | null)?.kind === "signed-out" ? "signed-out" : "offline");

/** The merged save holds nothing the cloud lacks: no upload (a career in another form is not new progress). */
const sameRecords = (left: CloudSave, right: CloudSave, ledgerSource?: string) => {
  const names = Object.keys(left.keys);
  return names.length === Object.keys(right.keys).length && names.every((name) => sameRecord(name, left.keys[name], right.keys[name], ledgerSource));
};

/** Why a sync did not finish: the service's reasons, or this device having no room for what the merge brought. */
export type SyncFailure = StoreFailure | "device-full";
export type SyncResult =
  | { status: "synced" | "up-to-date"; revision: number; applied: string[] }
  | { status: SyncFailure; applied: string[]; problem?: string };

export type SyncDevice = {
  /** This device's records and their change times. */
  read(): { records: Record<string, string>; stamps: SaveStamps };
  /** Write merged records on this device (the career through the career store). `refused`: the ones it had no room for. */
  apply(records: Record<string, string>, stamps: SaveStamps): { refused: readonly string[] } | void;
  /** This device's wallet ledger source (the career store's), so what a merge pays is booked to this device. */
  ledgerSource?(): string;
};

/**
 * Write the merge's changes on this device and add the ones written to `applied`. Returns the names it had no room for,
 * which the player is told about through the kept-aside notice.
 */
function writeHere(device: SyncDevice, changes: Record<string, string>, stamps: SaveStamps, applied: Set<string>): readonly string[] {
  if (!Object.keys(changes).length) return [];
  const refused = device.apply(changes, stamps)?.refused ?? [];
  for (const name of Object.keys(changes)) if (!refused.includes(name)) applied.add(name);
  tellArrivalsNotStored(changes, refused);
  return refused;
}

/** A finished sync, unless a write here was refused: then it is not complete, and the next sync writes it again. */
const finished = (result: SyncResult, refused: readonly string[]): SyncResult => (refused.length ? { status: "device-full", applied: result.applied } : result);

/** One sync: download, merge, write here, upload; on a conflict, start again (up to `attempts` times). */
export async function syncOnce(backend: CloudBackend, device: SyncDevice, { attempts = 3, now = () => new Date() } = {}): Promise<SyncResult> {
  const applied = new Set<string>();
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let remote: Awaited<ReturnType<CloudBackend["load"]>>;
    try { remote = await backend.load(); } catch (error) { return { status: thrownFailure(error), applied: [...applied] }; }
    if (remote && isNewerCloudSave(remote.save)) return { status: "outdated", applied: [...applied] };
    const remoteSave = remote && isCloudSave(remote.save) ? remote.save : null;
    const { records, stamps } = device.read();
    if (isNewerCareer(records[CAREER]) || isNewerCareer(remoteSave?.keys[CAREER])) return { status: "outdated", applied: [...applied] };
    const ledgerSource = device.ledgerSource?.();
    const readable = withoutRecords(records, unreadableTravellers(records));
    const arriving = readableCloudSave(remoteSave);
    const merged = mergeSaves(cloudSaveOf(readable, stamps, now()), arriving.readable, now(), ledgerSource);
    const changes = recordsToApply(records, merged, ledgerSource);
    const refused = writeHere(device, changes, merged.stamps, applied);
    // Only once the readable records are written: a stash is optional and must never take the room they need. One that
    // doesn't fit is told as "no room" through the kept-aside notice.
    if (remoteSave) keepArrivalsAside(remoteSave.keys, arriving.unreadable);
    if (remote && remoteSave && sameRecords(merged, remoteSave, ledgerSource)) return finished({ status: "up-to-date", revision: remote.revision, applied: [...applied] }, refused);
    // Pre-flight: never send a save the database would refuse; say which rule it breaks instead.
    const problem = cloudSaveProblem(merged);
    if (problem) return { status: problem.rule === "size" ? "too-large" : "refused", applied: [...applied], problem: problem.words };
    let result: StoreResult;
    try { result = await backend.store(merged, remote?.revision ?? 0); } catch (error) { return { status: thrownFailure(error), applied: [...applied] }; }
    if (result.ok) return finished({ status: "synced", revision: result.row.revision, applied: [...applied] }, refused);
    if (result.reason !== "conflict") return { status: result.reason, applied: [...applied], ...(result.problem ? { problem: result.problem } : {}) };
  }
  return { status: "conflict", applied: [...applied] };
}

/** What the Badge Office says when a sync did not go through. */
export const SYNC_MESSAGES: Record<SyncFailure, string> = {
  offline: "No connection right now. Your progress is safe here and syncs when you are back online.",
  conflict: "Another device was saving at the same time. Trying again shortly.",
  "rate-limited": "Saving a little too often. Trying again shortly.",
  "too-large": "Your save is larger than the cloud allows. Use a save file for now.",
  "signed-out": "You were signed out. Sign in again to keep syncing.",
  refused: "The save service refused this save. Your progress is safe on this device.",
  outdated: "Your save was made by a newer version of Dojo Deckbuilder. Reload this page to keep syncing. Your progress is safe.",
  "device-full": "Sync isn't complete: this device ran out of room for progress from the cloud. That progress is safe in the cloud; free some space here and the next sync tries again.",
};

/** The Badge Office's words for a failed sync: the general line, with the reason when the site knows it. */
export function syncMessage(result: SyncResult): string | null {
  if (result.status === "synced" || result.status === "up-to-date") return null;
  const { status, problem } = result as { status: SyncFailure; problem?: string };
  if (problem && status === "too-large") return `${problem} Your progress is safe on this device; use a save file for now.`;
  if (problem && status === "refused") return `The cloud did not take this save: ${problem} Your progress is safe on this device.`;
  return SYNC_MESSAGES[status];
}
