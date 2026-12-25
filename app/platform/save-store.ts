// The storage adapter: the one door every save goes through (docs/platform-plan.md, section 2.1).
//
// `saveStorage` (kept on the device) and `visitStorage` (this tab only) behave exactly like `localStorage` and
// `sessionStorage`, so a module swaps one for the other and keeps its own reducer, its own parsing and its own
// try/catch. What the adapter adds:
//   - one place to change where records live (a native store in an Android app later: `setSaveBackend`),
//   - a change time per synced record (`save-stamps`), which the "newest copy wins" rule and cloud sync read,
//   - change notices, which cloud sync listens to,
//   - ordered migrations that run before any page reads (`runSaveMigrations`).
//
// A few modules still write browser storage directly (Story Mode and the Forge, owned elsewhere). Their records carry
// no change time and send no notice by themselves, so `noticeOutsideWrites` compares every synced record with the
// fingerprint the adapter last saw and treats a difference as a change made now. Startup and cloud sync call it
// before they read, so newer Story Mode progress is never treated as older than a cloud copy.
//
// Framework-free and synchronous, like the browser storage it wraps. Blocked storage behaves like the browser:
// reads give null and writes throw. A caller catches the throw itself, or uses tryWrite / tryRemove for an optional record.
import { autoStyleRecord, isExported, isHeavy, isSynced, LEGACY_SAVE_PREFIX, legacyAutoStyleRecord, movesWithPlayer, recordName, SAVE_PREFIX, SAVE_RECORDS, saveKey, type SaveArea } from "./save-manifest.ts";
import { softFailure } from "./soft-failure.ts";

export { SAVE_PREFIX, saveKey };
export type StorageBackend = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
type BackendProvider = () => StorageBackend | null;

const browserProvider = (area: SaveArea): BackendProvider => () => {
  try {
    if (typeof window === "undefined") return null;
    return area === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null; // storage blocked by the browser's settings
  }
};
const providers: Record<SaveArea, BackendProvider> = { local: browserProvider("local"), visit: browserProvider("visit") };

/** Point an area at another store (tests; a native store inside an Android app). */
export function setSaveBackend(area: SaveArea, provider: BackendProvider) { providers[area] = provider; }
/** Back to the browser's own storage. */
export function resetSaveBackends() { providers.local = browserProvider("local"); providers.visit = browserProvider("visit"); }

// ---------- Change notices ----------

type SaveChange = { name: string; removed: boolean };
type ChangeListener = (change: SaveChange) => void;
const listeners = new Set<ChangeListener>();
/** Hear about every write to a record kept on the device. Returns the unsubscribe function. */
export function onSaveChange(listener: ChangeListener) { listeners.add(listener); return () => { listeners.delete(listener); }; }

// ---------- Records shown live ----------

const liveReaders = new Map<string, number>();
/**
 * Say that something on the page shows `name` live (it reads the record again on every change notice), so a cloud merge
 * that writes it updates the page in place and needs no refresh. Returns the release.
 */
export function showLive(name: string): () => void {
  liveReaders.set(name, (liveReaders.get(name) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (liveReaders.get(name) ?? 1) - 1;
    if (left > 0) liveReaders.set(name, left); else liveReaders.delete(name);
  };
}
/** Whether a merge that writes `name` shows on the page without a refresh. */
export const shownLive = (name: string) => (liveReaders.get(name) ?? 0) > 0;

// ---------- Change times ----------

const STAMPS = `${SAVE_PREFIX}save-stamps`;
export type SaveStamps = Record<string, string>;
const EPOCH = "1970-01-01T00:00:00.000Z";

/** When each synced record last changed on this device. A record from before stamps existed reads as the epoch. */
export function readStamps(backend: StorageBackend | null = providers.local()): SaveStamps {
  try {
    const parsed: unknown = JSON.parse(backend?.getItem(STAMPS) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => typeof value === "string" && !Number.isNaN(Date.parse(value))));
  } catch {
    return {};
  }
}
export const stampOf = (stamps: SaveStamps, name: string) => stamps[name] ?? EPOCH;

let clock = () => new Date();
/** Tests fix the clock. */
export function setSaveClock(next: () => Date) { clock = next; }

// ---------- Fingerprints (to notice writes made around the adapter) ----------

const PRINTS = `${SAVE_PREFIX}save-prints`;
type Prints = Record<string, string>;

/** A short fingerprint of a record's text (FNV-1a, plus the length). Not a checksum against tampering. */
export function fingerprint(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${text.length.toString(36)}.${hash.toString(36)}`;
}

function readPrints(backend: StorageBackend): Prints | null {
  try {
    const text = backend.getItem(PRINTS);
    if (text === null) return null;
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => typeof value === "string"));
  } catch {
    return {};
  }
}

/** Record the change time and fingerprint of synced records the adapter just wrote (`at` per name). */
function remember(backend: StorageBackend, at: Record<string, string | null>) {
  try {
    const stamps = readStamps(backend), prints = readPrints(backend) ?? {};
    for (const [name, time] of Object.entries(at)) {
      if (time) stamps[name] = time;
      const value = backend.getItem(saveKey(name));
      // A record removed without a change time of its own (a slot switch, the picture leaving) takes its old change
      // time with it: a record written later under that name starts with none, never with the previous owner's.
      if (value === null) { delete prints[name]; if (!time) delete stamps[name]; }
      else prints[name] = fingerprint(value);
    }
    backend.setItem(STAMPS, JSON.stringify(stamps));
    backend.setItem(PRINTS, JSON.stringify(prints));
  } catch {
    /* storage full: the record itself was written; it reads as older, which only matters when merging */
  }
}

const tell = (change: SaveChange) => {
  for (const listener of listeners) {
    try { listener(change); } catch (error) { softFailure("save-listener", error); /* a listener never breaks a save */ }
  }
};

function afterChange(area: SaveArea, backend: StorageBackend, key: string, removed: boolean) {
  if (area !== "local") return;
  const name = recordName(key);
  if (name === null || key === STAMPS || key === PRINTS) return;
  if (isSynced(name)) remember(backend, { [name]: clock().toISOString() });
  tell({ name, removed });
}

/**
 * Find synced records written around the adapter since it last looked (Story Mode and the Forge write directly), give
 * each a change time of now and send the usual notice. The first look on a device only learns the fingerprints: a
 * record from before then keeps the time it had. Returns the names found changed.
 */
export function noticeOutsideWrites(backend: StorageBackend | null = providers.local()): string[] {
  if (!backend) return [];
  try {
    const prints = readPrints(backend);
    const records = Object.fromEntries(Object.entries(listRecords(backend)).filter(([name]) => isSynced(name)));
    if (prints === null) {
      backend.setItem(PRINTS, JSON.stringify(Object.fromEntries(Object.entries(records).map(([name, value]) => [name, fingerprint(value)]))));
      return [];
    }
    const now = clock().toISOString();
    const changed: Record<string, string | null> = {};
    for (const [name, value] of Object.entries(records)) if (prints[name] !== fingerprint(value)) changed[name] = now;
    for (const name of Object.keys(prints)) if (!(name in records)) changed[name] = null;
    if (!Object.keys(changed).length) return [];
    remember(backend, changed);
    for (const name of Object.keys(changed)) tell({ name, removed: changed[name] === null });
    return Object.keys(changed);
  } catch {
    return []; // storage blocked or full: the next look tries again
  }
}

// ---------- The prefix move (repository move, Dec 12) ----------
//
// Releases before the move kept every record under LEGACY_SAVE_PREFIX (`dojo-deckbuilder-v2:`). The first start of this
// release copies each one under SAVE_PREFIX (`paper-fu:`) when that name is still empty, raw (no change times or
// notices: `save-stamps` and `save-prints` are copied like any record, so nothing reads as newly changed), then writes
// `save-prefix-moved`. The old records are never removed in this release. Until the move has finished (storage full or
// blocked part-way), reads of an empty record fall back to its old copy.

const PREFIX_MOVED = `${SAVE_PREFIX}save-prefix-moved`;

function legacyFallback(backend: StorageBackend, key: string): string | null {
  if (!key.startsWith(SAVE_PREFIX) || key === PREFIX_MOVED) return null;
  if (backend.getItem(PREFIX_MOVED) !== null) return null;
  return backend.getItem(`${LEGACY_SAVE_PREFIX}${key.slice(SAVE_PREFIX.length)}`);
}

/**
 * Copy every `dojo-deckbuilder-v2:*` record to `paper-fu:*` once (never overwriting, never removing). Returns the names
 * copied. Safe to call on every start: once `save-prefix-moved` is written it does nothing.
 */
export function moveSavePrefix(backend: StorageBackend | null): string[] {
  if (!backend) return [];
  try {
    if (backend.getItem(PREFIX_MOVED) !== null) return [];
    const oldKeys: string[] = [];
    for (let index = 0; index < backend.length; index += 1) {
      const key = backend.key(index);
      if (key?.startsWith(LEGACY_SAVE_PREFIX)) oldKeys.push(key);
    }
    const copied: string[] = [];
    for (const oldKey of oldKeys) {
      const name = oldKey.slice(LEGACY_SAVE_PREFIX.length), value = backend.getItem(oldKey);
      if (value === null || backend.getItem(saveKey(name)) !== null) continue;
      backend.setItem(saveKey(name), value);
      copied.push(name);
    }
    backend.setItem(PREFIX_MOVED, "1");
    return copied;
  } catch {
    return []; // storage full or blocked: not marked, so the next start finishes it; reads fall back meanwhile
  }
}

/** The prefix move for both areas: the device's records and this tab's visit records (a reload across the update). */
export function moveSavePrefixes() { moveSavePrefix(providers.local()); moveSavePrefix(providers.visit()); }

// ---------- Account switches in another tab ----------
//
// Signing in or out swaps the player records in use (app/platform/account-slots.ts) and writes down whose they are in
// `paper-fu-slots-v1`. Another open tab still holds the previous player's records in memory: from the moment the
// marker changes under it, that tab may no longer write player records (a write throws, as on blocked storage, and
// every caller already catches) and it reloads. Device records (settings, bookkeeping) are nobody's and still write.

const SLOTS_KEY = `${SAVE_PREFIX}paper-fu-slots-v1`;
/** The marker as this tab last saw it, or undefined while nothing watches (Node tests, a build without sign-in). */
let slotsSeen: string | null | undefined;
const switchListeners = new Set<() => void>();
const readMarker = (backend: StorageBackend) => { try { return backend.getItem(SLOTS_KEY); } catch { return slotsSeen ?? null; } };

/** True (and every watcher told) when another tab changed whose records are in use since this tab looked. */
function switchedElsewhere(backend: StorageBackend) {
  if (slotsSeen === undefined || readMarker(backend) === slotsSeen) return false;
  for (const listener of switchListeners) { try { listener(); } catch (error) { softFailure("save-switch-listener", error); /* a listener never breaks a save */ } }
  return true;
}
/** A write this tab makes to the marker is its own switch, not another tab's. */
function noteOwnMarker(key: string, backend: StorageBackend) { if (key === SLOTS_KEY && slotsSeen !== undefined) slotsSeen = readMarker(backend); }

/**
 * Hear when another tab switches accounts (its storage event, or a write here finding the marker changed), and refuse
 * this tab's player-record writes from then on. Returns the unsubscribe function.
 */
export function watchAccountSwitches(onSwitch: () => void) {
  const backend = providers.local();
  slotsSeen = backend ? readMarker(backend) : null;
  switchListeners.add(onSwitch);
  const onStorage = (event: StorageEvent) => { if (event.key === SLOTS_KEY && event.newValue !== slotsSeen) onSwitch(); };
  const browser = typeof window !== "undefined" && typeof window.addEventListener === "function";
  if (browser) window.addEventListener("storage", onStorage);
  return () => {
    switchListeners.delete(onSwitch);
    if (browser) window.removeEventListener("storage", onStorage);
    if (!switchListeners.size) slotsSeen = undefined;
  };
}

const ANOTHER_TAB = "Another tab switched accounts: this page reloads before it saves.";
/** Refuse a player-record write once another tab has switched accounts. */
function guardPlayerWrite(key: string, backend: StorageBackend) {
  const name = recordName(key);
  if (name !== null && movesWithPlayer(name) && switchedElsewhere(backend)) throw new Error(ANOTHER_TAB);
}

// ---------- The two stores ----------

type SaveStorage = StorageBackend & { readonly available: boolean };

function areaStorage(area: SaveArea): SaveStorage {
  const backend = () => providers[area]();
  const required = () => {
    const target = backend();
    if (!target) throw new Error("Browser storage is not available.");
    return target;
  };
  return {
    get length() { try { return backend()?.length ?? 0; } catch { return 0; } },
    get available() { return backend() !== null; },
    key(index: number) { try { return backend()?.key(index) ?? null; } catch { return null; } },
    getItem(key: string) {
      try {
        const target = backend();
        if (!target) return null;
        return target.getItem(key) ?? legacyFallback(target, key);
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string) {
      const target = required();
      if (area === "local") guardPlayerWrite(key, target);
      // Writing the text a record already holds is not a change: it keeps the change time of the last real one, so an
      // older choice written again (a page saving what it loaded) never reads as newer than a choice made on another
      // device (decision 307).
      const unchanged = target.getItem(key) === value;
      // Call the method on the store itself: the live mat's effects watch `localStorage.setItem` for the match record.
      target.setItem(key, value);
      if (area === "local") noteOwnMarker(key, target);
      if (!unchanged) afterChange(area, target, key, false);
    },
    removeItem(key: string) {
      const target = required();
      if (area === "local") guardPlayerWrite(key, target);
      const had = target.getItem(key) !== null;
      target.removeItem(key);
      if (had) afterChange(area, target, key, true);
    },
  };
}

/** Records kept on this device (localStorage, or a native store later). */
export const saveStorage = areaStorage("local");
/** Records kept for this tab's visit only (sessionStorage). */
export const visitStorage = areaStorage("visit");

// Optional writes: for records the app can live without for a visit (a remembered tab, a speed, a way back), a blocked
// store's throw is expected and the fallback is always "keep it in memory this visit", so there is nothing to report.
// Records that must not vanish quietly keep their own catch and call softFailure instead.

/** Write `value` under `key`; false when there is no storage or it refused the write. */
export function tryWrite(storage: Pick<Storage, "setItem"> | null | undefined, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Remove `key`; false when there is no storage or it refused the removal. */
export function tryRemove(storage: Pick<Storage, "removeItem"> | null | undefined, key: string): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}


/** Every record on the device under the prefix, by name. */
export function listRecords(storage: Pick<StorageBackend, "key" | "length" | "getItem"> = saveStorage): Record<string, string> {
  const records: Record<string, string> = {};
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    const name = key ? recordName(key) : null;
    if (name === null) continue;
    const value = storage.getItem(key!);
    if (value !== null) records[name] = value;
  }
  return records;
}

/** The records a save file carries (`light`: the transfer code, without replays, postcards and matches in progress). */
export function exportableRecords(storage: Pick<StorageBackend, "key" | "length" | "getItem"> = saveStorage, { light = false } = {}) {
  return Object.fromEntries(Object.entries(listRecords(storage)).filter(([name]) => isExported(name) && !(light && isHeavy(name))));
}

/** Run before applyRecords replaces a stored record: app/platform/unreadable-saves.ts keeps text this build can't read aside. */
let beforeReplace: (backend: StorageBackend, key: string) => void = () => {};
export function onBeforeReplace(hook: (backend: StorageBackend, key: string) => void) { beforeReplace = hook; }

/** What a set of writes did: the names written, and the names whose write the store refused (storage full). */
export type AppliedRecords = { written: string[]; refused: string[] };

/**
 * Write a set of records with the change times they carry (a cloud merge) instead of "now". A null value removes the
 * record. A write the store refuses is skipped and named in `refused`, so the caller can tell the player and try again
 * (cloud sync does both); the other records are still written. Change notices go out as for any write.
 */
export function applyRecordsReporting(records: Record<string, string | null>, stamps: SaveStamps = {}): AppliedRecords {
  const backend = providers.local();
  if (!backend) return { written: [], refused: [] };
  const written: string[] = [], refused: string[] = [];
  for (const [name, value] of Object.entries(records)) {
    if (movesWithPlayer(name) && switchedElsewhere(backend)) continue; // another tab switched accounts: see above
    try {
      beforeReplace(backend, saveKey(name));
      if (value === null) backend.removeItem(saveKey(name));
      else backend.setItem(saveKey(name), value);
      written.push(name);
    } catch (error) {
      softFailure("apply-record-refused", error);
      refused.push(name);
    }
  }
  // The records keep the change times they arrived with; their fingerprints are learnt so they never read as new.
  remember(backend, Object.fromEntries(written.filter(isSynced).map((name) => [name, stamps[name] ?? null])));
  for (const name of written) tell({ name, removed: records[name] === null });
  return { written, refused };
}

/** `applyRecordsReporting` for a caller that needs only the names written. */
export const applyRecords = (records: Record<string, string | null>, stamps: SaveStamps = {}) => applyRecordsReporting(records, stamps).written;
const FORMAT = `${SAVE_PREFIX}save-format`;
type Migration = { to: number; run: (backend: StorageBackend) => void };

/** Copy every record listed with `renamedFrom` to its current name, when the current name is still empty. */
export function migrateRenamedRecords(backend: StorageBackend) {
  for (const spec of SAVE_RECORDS) {
    for (const oldName of spec.renamedFrom ?? []) {
      const oldKey = saveKey(oldName), newKey = saveKey(spec.name);
      const value = backend.getItem(oldKey);
      if (value === null) continue;
      if (backend.getItem(newKey) === null) backend.setItem(newKey, value);
      // Remove the old record only once the new name reads back the same text. When both names already held
      // different records, both stay: a migration never decides which progress to throw away.
      if (backend.getItem(newKey) === value) backend.removeItem(oldKey);
    }
  }
}

/**
 * Rename every Auto style record from `auto-style:<profile>` (a colon, which the cloud refuses) to
 * `auto-style.<profile>`. Copies first, removes the old record only once the copy reads back, and never overwrites a
 * style already kept under the new name. The change time moves with it, so the record is not taken for new.
 */
function migrateAutoStyleNames(backend: StorageBackend) {
  const prefix = saveKey(legacyAutoStyleRecord("-")).slice(0, -1);
  const oldKeys: string[] = [];
  for (let index = 0; index < backend.length; index += 1) {
    const key = backend.key(index);
    if (key?.startsWith(prefix)) oldKeys.push(key);
  }
  if (!oldKeys.length) return;
  const stamps = readStamps(backend);
  let prints: Prints = {};
  try { prints = JSON.parse(backend.getItem(PRINTS) ?? "{}") as Prints; } catch { /* unreadable: the next look relearns them */ }
  for (const oldKey of oldKeys) {
    const value = backend.getItem(oldKey);
    if (value === null) continue;
    const oldName = recordName(oldKey)!, newName = autoStyleRecord(oldKey.slice(prefix.length));
    const newKey = saveKey(newName);
    if (backend.getItem(newKey) === null) {
      backend.setItem(newKey, value);
      if (stamps[oldName]) stamps[newName] = stamps[oldName];
      if (prints[oldName]) prints[newName] = prints[oldName];
    }
    if (backend.getItem(newKey) === value) { backend.removeItem(oldKey); delete stamps[oldName]; delete prints[oldName]; }
  }
  backend.setItem(STAMPS, JSON.stringify(stamps));
  backend.setItem(PRINTS, JSON.stringify(prints));
}

const MIGRATIONS: readonly Migration[] = [
  // 1: the adapter arrives. Records written before change times existed read as the epoch (oldest), so any copy
  //    stamped later wins a merge; renamed records are carried over.
  { to: 1, run: migrateRenamedRecords },
  // 2 (Dec 12, decision 309): the Auto style records lose the colon the cloud refuses.
  { to: 2, run: migrateAutoStyleNames },
];

/** Run the migrations this device has not run yet. Returns the format reached. Safe to call on every start. */
export function runSaveMigrations(backend: StorageBackend | null = providers.local(), migrations: readonly Migration[] = MIGRATIONS) {
  if (!backend) return 0;
  moveSavePrefix(backend); // before the format number is read: it moves with the rest
  let format = 0;
  try { format = Number(backend.getItem(FORMAT) ?? 0) || 0; } catch { return 0; }
  for (const migration of migrations) {
    if (migration.to <= format) continue;
    try {
      migration.run(backend);
      backend.setItem(FORMAT, String(migration.to));
      format = migration.to;
    } catch {
      break; // storage full or blocked: stop here, nothing was removed, the next start continues
    }
  }
  return format;
}

// The prefix move runs as soon as the adapter loads, before any module that reads a save evaluates (startup runs it
// again, which is a no-op once done). Outside a browser there is no store and nothing happens.
moveSavePrefixes();
