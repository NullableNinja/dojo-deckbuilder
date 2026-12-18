// The Card Forge binder, store v3: every design the player keeps on this device, without a limit, and the Forge Five
// (the favourites whose cards join the Market in the player's own matches, app/forge/forge-five.ts). Framework-free, so Node
// tests it: every change is a pure function from one binder to the next, and storage is passed in.
//
// Storage contract:
//   - The text lives in localStorage under `paper-fu-forge-v3` (about 1 KB a design). An uploaded picture lives in
//     IndexedDB (app/forge/forge-pictures.ts); the design then holds `idb:<uid>` in place of the picture.
//   - The old store (`paper-fu-forge-v1`: an array of up to 24 designs) is read when there is no v3 record and is
//     migrated in memory; it is never written or removed, so going back a release still finds it.
//   - A save that does not fit says so; nothing is ever dropped without the player's say.
//   - The binder records the menu it was last read under (`menuRevision`, app/forge/card-forge.ts) and each design's cost when
//     it was filed (`filedCost`). When a menu update clamps or re-prices a saved design, reading the binder adds a
//     `notice` to that entry ("Draw cards 3 → 2, Focus cost 4 → 3"); the binder card shows it until the design is opened.
import { customCardProblems } from "../../engine/custom-cards.mjs";
import { cleanDesign, costOf, effectsFor, FORGE_KINDS, FORGE_MENU, MENU_REVISION, specOf, type ForgeDesign, type ForgeKind } from "./card-forge.ts";

import { SAVE_PREFIX } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";
import { softFailure } from "../platform/soft-failure.ts";
export const BINDER_V1_KEY = "paper-fu-forge-v1";
export const BINDER_KEY = "paper-fu-forge-v3";
const STORAGE_PREFIX = SAVE_PREFIX;
const BINDER_FILE_FORMAT = "paper-fu-forge-binder";
/** The largest binder file Import reads. */
export const MAX_FILE_BYTES = 2_000_000;
/** How many binder cards the grid renders before "Show more". */
export const GRID_CHUNK = 48;
const UID_LENGTH = 8;
const UID = /^[A-Z0-9]{8}$/;
const UID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
/** The most cards the Forge Five can ever hold (content/card-forge.json market.maxCards). */
export const FIVE_MAX = Number((FORGE_MENU as unknown as { market?: { maxCards?: number } }).market?.maxCards ?? 5);

export type BinderOrigin = "share" | "import" | "template";
export type BinderEntry = {
  /** 8 characters [A-Z0-9]; the card's catalog ID is FORGE-<uid>. It never changes, whatever is edited. */
  uid: string;
  /** The "No. 0042" stamp: counts up on this device. */
  serial: number;
  createdAt: string;
  updatedAt: string;
  design: ForgeDesign;
  origin?: BinderOrigin;
  /** The design's Focus cost when it was last filed or read, so a re-pricing can be told. */
  filedCost?: number;
  /** What a menu update changed on this design, until the player opens it ("Updated by the Forge: …"). */
  notice?: string[];
};
/** `menuRevision`: the menu this binder was last read under (MENU_REVISION). */
export type Binder = { v: 3; nextSerial: number; designs: BinderEntry[]; five: string[]; fiveOn: boolean; menuRevision?: string };
type BinderFile = { format: typeof BINDER_FILE_FORMAT; v: 3; exportedAt: string; designs: Omit<BinderEntry, "serial">[]; five: string[] };

export const emptyBinder = (): Binder => ({ v: 3, nextSerial: 1, designs: [], five: [], fiveOn: true, menuRevision: MENU_REVISION });
export const serialLabel = (serial: number) => `No. ${String(serial).padStart(4, "0")}`;
export const pictureRef = (uid: string) => `idb:${uid}`;
export const isPictureRef = (picture: string | null | undefined): picture is string => typeof picture === "string" && picture.startsWith("idb:");
/** The picture a design shows: its stored picture once loaded (`pictures`, by uid), an inline one, or null. */
export const pictureUrlOf = (picture: string | null | undefined, pictures: Record<string, string>) => isPictureRef(picture) ? pictures[picture.slice(4)] ?? null : picture ?? null;
/** What a saved card's postcard is drawn from: its link, its serial and its picture. */
export const postcardKey = (entry: Pick<BinderEntry, "serial" | "design">, url: string, pictures: Record<string, string>) => `${url}|${entry.serial}|${pictureUrlOf(entry.design.picture, pictures) ?? ""}`;

/** A new uid that is not in `taken`. `random` returns [0, 1): the browser passes a crypto-backed one, tests a seeded one. */
export function newUid(random: () => number, taken: Iterable<string> = []): string {
  const used = new Set(taken);
  for (;;) {
    const uid = Array.from({ length: UID_LENGTH }, () => UID_ALPHABET[Math.floor(random() * UID_ALPHABET.length) % UID_ALPHABET.length]).join("");
    if (!used.has(uid)) return uid;
  }
}

/** The stable uid of a v1 design: its `forge-<milliseconds>` ID in base 36, so a migration always gives the same uid. */
export function uidFromLegacyId(id: string): string | null {
  const ms = /^forge-(\d+)$/.exec(id)?.[1];
  if (!ms) return null;
  return Number(ms).toString(36).toUpperCase().padStart(UID_LENGTH, "0").slice(-UID_LENGTH);
}

/**
 * Two designs are the same card when every field the player made matches. A stored picture is compared by its ref;
 * `withPicture: false` ignores pictures (a binder file carries none).
 */
export const designKey = (design: ForgeDesign, withPicture = true) => JSON.stringify({ ...cleanDesign(design), ...(withPicture ? {} : { picture: null }) });

// ---------- Reading, migrating and writing ----------

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type V1Entry = { id?: unknown; savedAt?: unknown; design?: unknown };

/**
 * The v1 list as a v3 binder. Each design keeps a uid made from its old ID; identical designs merge into the oldest;
 * serials count up from the oldest save. The Forge Five starts empty (v1 had none). Pictures stay inline until the
 * Forge page moves them to IndexedDB.
 */
export function migrateV1(list: unknown, random: () => number = Math.random): Binder {
  const entries = (Array.isArray(list) ? list : []) as V1Entry[];
  const oldestFirst = entries.filter((entry) => entry && typeof entry === "object")
    .map((entry) => ({ id: String(entry.id ?? ""), at: typeof entry.savedAt === "string" ? entry.savedAt : new Date(0).toISOString(), design: cleanDesign(entry.design as ForgeDesign) }))
    .sort((left, right) => left.at.localeCompare(right.at));
  const seen = new Set<string>();
  const uids = new Set<string>();
  const kept: BinderEntry[] = [];
  for (const entry of oldestFirst) {
    const key = designKey(entry.design);
    if (seen.has(key)) continue;
    seen.add(key);
    const legacy = uidFromLegacyId(entry.id);
    const uid = legacy && !uids.has(legacy) ? legacy : newUid(random, uids);
    uids.add(uid);
    kept.push({ uid, serial: kept.length + 1, createdAt: entry.at, updatedAt: entry.at, design: entry.design });
  }
  return { v: 3, nextSerial: kept.length + 1, designs: kept.reverse(), five: [], fiveOn: true };
}

const MAX_NOTICE = 8;
const shortText = (value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 24 ? value : null;
const effectLabel = (id: string) => FORGE_MENU.effects.find((effect) => effect.id === id)?.label ?? id;

/**
 * What cleaning a stored design under this menu changed, in words: a type, power, zone or effect amount the menu no
 * longer allows, an effect it dropped or had to add, and the Focus cost against `filedCost` (its cost when filed).
 * [] when nothing changed. `raw` is the design as stored; `clean` is cleanDesign(raw).
 */
export function menuUpdateNotes(raw: unknown, clean: ForgeDesign, filedCost?: number): string[] {
  const stored = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof ForgeDesign, unknown>>;
  const notes: string[] = [];
  const kind = FORGE_MENU.kinds[clean.kind];
  const storedKind = shortText(stored.kind);
  if (storedKind && storedKind !== clean.kind) notes.push(`Type ${storedKind} → ${clean.kind}`);
  else {
    const power = Number(stored.power);
    if (kind.stat && stored.power !== undefined && Number.isFinite(power) && power !== clean.power) notes.push(`${kind.stat} ${power} → ${clean.power}`);
    const zone = shortText(stored.zone);
    if (kind.zone && zone && zone !== clean.zone) notes.push(`Zone ${zone} → ${clean.zone}`);
  }
  const storedEffects = (Array.isArray(stored.effects) ? stored.effects : []).filter((entry): entry is { id: string; amount: unknown } => Boolean(shortText(entry?.id)));
  for (const entry of storedEffects) {
    const kept = clean.effects.find((effect) => effect.id === entry.id);
    if (!kept) notes.push(`${effectLabel(entry.id)} removed`);
    else if (Number(entry.amount) !== kept.amount && Number.isFinite(Number(entry.amount))) notes.push(`${effectLabel(entry.id)} ${Number(entry.amount)} → ${kept.amount}`);
  }
  if (Array.isArray(stored.effects)) for (const effect of clean.effects) if (!storedEffects.some((entry) => entry.id === effect.id)) notes.push(`${effectLabel(effect.id)} added`);
  const cost = costOf(clean);
  if (Number.isFinite(filedCost) && filedCost !== cost) notes.push(`Focus cost ${filedCost} → ${cost}`);
  return notes;
}

const storedNotice = (value: unknown) => (Array.isArray(value) ? value : []).filter((line): line is string => typeof line === "string" && line.length <= 80);

/** One stored entry, cleaned; a menu update since the binder was last read adds its notes to the entry's notice. */
function parseEntry(entry: BinderEntry, revised: boolean): BinderEntry {
  const design = cleanDesign(entry.design);
  const notice = [...storedNotice(entry.notice), ...(revised ? menuUpdateNotes(entry.design, design, Number(entry.filedCost ?? NaN)) : [])].slice(-MAX_NOTICE);
  return {
    uid: entry.uid, serial: Math.max(1, Math.round(Number(entry.serial)) || 1), createdAt: String(entry.createdAt ?? ""), updatedAt: String(entry.updatedAt ?? ""), design,
    ...(entry.origin ? { origin: entry.origin } : {}), filedCost: costOf(design), ...(notice.length ? { notice } : {}),
  };
}

/** A stored v3 record, cleaned; null when it is not one. */
export function parseBinder(text: string | null): Binder | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text);
    if (raw?.v !== 3 || !Array.isArray(raw.designs)) return null;
    const revised = raw.menuRevision !== MENU_REVISION;
    const designs: BinderEntry[] = raw.designs.filter((entry: BinderEntry) => entry && UID.test(String(entry.uid))).map((entry: BinderEntry) => parseEntry(entry, revised));
    const uids = new Set(designs.map((entry) => entry.uid));
    const five = (Array.isArray(raw.five) ? raw.five : []).filter((uid: unknown, index: number, list: unknown[]) => typeof uid === "string" && uids.has(uid) && list.indexOf(uid) === index).slice(0, FIVE_MAX);
    const nextSerial = Math.max(Number(raw.nextSerial) || 1, ...designs.map((entry) => entry.serial + 1));
    return { v: 3, nextSerial, designs, five, fiveOn: raw.fiveOn !== false, menuRevision: MENU_REVISION };
  } catch (error) { softFailure("forge: binder record", error); return null; }
}

/** The binder with a design's "Updated by the Forge" notice read (the player opened it). */
export function clearNotice(binder: Binder, uid: string): Binder {
  if (!binder.designs.some((entry) => entry.uid === uid && entry.notice)) return binder;
  return { ...binder, designs: binder.designs.map((entry) => entry.uid === uid ? (({ notice: _notice, ...rest }) => rest)(entry) : entry) };
}

/** The binder on this device: the v3 record, else the old v1 list migrated, else an empty binder. Never throws. */
/** The v3 binder record; `readBinderFrom` falls back to the v1 list (another key) when it is missing. */
export const binderRecord = defineRecord<Binder>({ label: "Card Forge binder", key: STORAGE_PREFIX + BINDER_KEY, version: 3, deserialize: (text) => text, parse: (text) => parseBinder(text as string), empty: emptyBinder });
const binderV1Record = defineRecord<Binder>({ label: "older Card Forge binder", key: STORAGE_PREFIX + BINDER_V1_KEY, version: 1, parse: migrateV1, empty: emptyBinder });

export function readBinderFrom(storage: StorageLike | null): Binder {
  return binderRecord.peek(storage) ?? binderV1Record.read(storage);
}

/** Write the binder; `ok: false` when the browser would not keep it (storage full or blocked). */
export const writeBinderTo = (storage: StorageLike | null, binder: Binder): { ok: boolean } => ({ ok: binderRecord.write(binder, storage) });

/**
 * A profile bundle's records with the binder in v3 form: an older bundle that carries only the v1 list gets its v3
 * record made from it, so loading it replaces this device's binder as it replaces every other record.
 */
export function withBinderV3(keys: Record<string, string>): Record<string, string> {
  if (keys[BINDER_KEY] || !keys[BINDER_V1_KEY]) return keys;
  try { return { ...keys, [BINDER_KEY]: JSON.stringify(migrateV1(JSON.parse(keys[BINDER_V1_KEY]))) }; } catch (error) { softFailure("forge: binder v1 migration", error); return keys; }
}

// ---------- Saving and removing ----------

type SaveOptions = { openUid?: string | null; asCopy?: boolean; origin?: BinderOrigin; now: string; random: () => number };

/**
 * Save a design: over the open design (same uid, same serial) unless `asCopy`, else as a new entry at the front with a
 * new uid and the next serial.
 */
export function saveDesign(binder: Binder, design: ForgeDesign, { openUid, asCopy = false, origin, now, random }: SaveOptions): { binder: Binder; entry: BinderEntry; created: boolean } {
  const open = !asCopy && openUid ? binder.designs.find((entry) => entry.uid === openUid) : undefined;
  if (open) {
    const { notice: _notice, ...kept } = open;
    const entry = { ...kept, design: cleanDesign(design), updatedAt: now, filedCost: costOf(cleanDesign(design)) };
    return { binder: { ...binder, designs: binder.designs.map((other) => other.uid === open.uid ? entry : other) }, entry, created: false };
  }
  const uid = newUid(random, binder.designs.map((entry) => entry.uid));
  const entry: BinderEntry = { uid, serial: binder.nextSerial, createdAt: now, updatedAt: now, design: cleanDesign(design), ...(origin ? { origin } : {}), filedCost: costOf(cleanDesign(design)) };
  return { binder: { ...binder, nextSerial: binder.nextSerial + 1, designs: [entry, ...binder.designs] }, entry, created: true };
}

/** The design with a new picture value (a stored ref, or none), as saved. */
export function setPicture(binder: Binder, uid: string, picture: string | null): Binder {
  return { ...binder, designs: binder.designs.map((entry) => entry.uid === uid ? { ...entry, design: { ...entry.design, picture } } : entry) };
}

/** What Undo needs to put a removed design back exactly where it was, Forge Five slot included. */
export type Removal = { entry: BinderEntry; index: number; fiveIndex: number };

export function removeDesign(binder: Binder, uid: string): { binder: Binder; removal: Removal | null } {
  const index = binder.designs.findIndex((entry) => entry.uid === uid);
  if (index < 0) return { binder, removal: null };
  const removal = { entry: binder.designs[index], index, fiveIndex: binder.five.indexOf(uid) };
  return { binder: { ...binder, designs: binder.designs.filter((entry) => entry.uid !== uid), five: binder.five.filter((other) => other !== uid) }, removal };
}

/**
 * Undo a removal. A uid already back in the binder is left as it is. The design takes its Forge Five slot back only
 * while one of the `slots` open slots is free: Undo never pushes another starred card out of play.
 */
export function restoreDesign(binder: Binder, { entry, index, fiveIndex }: Removal, slots = FIVE_MAX): Binder {
  if (binder.designs.some((other) => other.uid === entry.uid)) return binder;
  const designs = [...binder.designs];
  designs.splice(Math.min(index, designs.length), 0, entry);
  const five = activeFive(binder, slots);
  const waiting = binder.five.slice(five.length);
  if (fiveIndex >= 0 && five.length < Math.min(slots, FIVE_MAX)) five.splice(Math.min(fiveIndex, five.length), 0, entry.uid);
  return { ...binder, designs, five: [...five, ...waiting] };
}

// ---------- The Forge Five ----------


type FiveToggle = "added" | "removed" | "full";
/**
 * Star or unstar a design. With every open slot filled, nothing changes and the answer is "full": the page then
 * offers the swap sheet. `slots` is how many Forge Five slots the player has opened (app/forge/forge-five.ts).
 */
export function toggleFive(binder: Binder, uid: string, slots: number): { binder: Binder; result: FiveToggle } {
  if (activeFive(binder, slots).includes(uid)) return { binder: { ...binder, five: binder.five.filter((other) => other !== uid) }, result: "removed" };
  if (!binder.designs.some((entry) => entry.uid === uid)) return { binder, result: "full" };
  if (activeFive(binder, slots).length >= Math.min(slots, FIVE_MAX)) return { binder, result: "full" };
  return { binder: { ...binder, five: [...activeFive(binder, slots), uid] }, result: "added" };
}

/**
 * Put `inUid` in the slot `outUid` holds. A card waiting beyond the open slots (starred when more slots were open)
 * trades places with it, so the card it replaces waits instead.
 */
export function swapFive(binder: Binder, outUid: string, inUid: string): Binder {
  const from = binder.five.indexOf(outUid), to = binder.five.indexOf(inUid);
  if (from < 0 || (to >= 0 && to < from) || !binder.designs.some((entry) => entry.uid === inUid)) return binder;
  return { ...binder, five: binder.five.map((uid) => uid === outUid ? inUid : uid === inUid ? outUid : uid) };
}

/** Move a Forge Five card one slot earlier (-1) or later (+1). */
export function moveFive(binder: Binder, uid: string, step: -1 | 1): Binder {
  const from = binder.five.indexOf(uid);
  const to = from + step;
  if (from < 0 || to < 0 || to >= binder.five.length) return binder;
  const five = [...binder.five];
  [five[from], five[to]] = [five[to], five[from]];
  return { ...binder, five };
}

/** The uids of the Forge Five that are in play: the first `slots` of them, in slot order. */
export const activeFive = (binder: Binder, slots: number) => binder.five.slice(0, Math.max(0, Math.min(slots, FIVE_MAX)));
/** The Forge Five's binder entries, in slot order. */
export function fiveEntries(binder: Binder, slots: number): BinderEntry[] {
  const byUid = new Map(binder.designs.map((entry) => [entry.uid, entry]));
  return activeFive(binder, slots).map((uid) => byUid.get(uid)).filter((entry): entry is BinderEntry => Boolean(entry));
}

/** The engine card spec of a binder design: catalog ID FORGE-<uid>, which no rename or edit changes. */
export const entrySpec = (entry: BinderEntry) => specOf(entry.design, entry.uid);
const CATALOG_PREFIX = "FORGE-";
/** The binder uid a forged card's catalog ID was made from (entrySpec's inverse), or null for a test-bench slot number. */
export function uidOfCatalogId(catalogId: string): string | null {
  const uid = catalogId.startsWith(CATALOG_PREFIX) ? catalogId.slice(CATALOG_PREFIX.length) : "";
  return UID.test(uid) ? uid : null;
}

// ---------- Organising ----------

export type BinderSort = "newest" | "name" | "cost" | "played" | "wins";
/** The sorts that rank by a number, highest play first (cost: cheapest first). */
type MeasuredSort = Extract<BinderSort, "cost" | "played" | "wins">;
/** How each measured sort scores a design: the Forge's price, and its record in the ledger (app/forge/forge-ledger.ts). */
export type BinderMeasures = Record<MeasuredSort, (entry: BinderEntry) => number>;
export type BinderFilter = "all" | ForgeKind | "five";
export const BINDER_SORTS: { id: BinderSort; label: string }[] = [{ id: "newest", label: "Newest" }, { id: "name", label: "Name" }, { id: "cost", label: "Focus cost" }, { id: "played", label: "Most played" }, { id: "wins", label: "Most wins" }];
export const BINDER_FILTERS: { id: BinderFilter; label: string }[] = [{ id: "all", label: "All" }, ...FORGE_KINDS.map((kind) => ({ id: kind, label: kind })), { id: "five", label: "★ Forge Five" }];

const newestFirst = (left: BinderEntry, right: BinderEntry) => right.updatedAt.localeCompare(left.updatedAt) || right.serial - left.serial;

/**
 * The binder's designs for one filter and sort. `measures` score the numeric sorts (passed in, so this stays pure):
 * Focus cost lowest first, Most played and Most wins highest first, ties newest first. The Forge Five filter shows the
 * cards in the `slots` open slots: the ones that play.
 */
export function arrangeBinder(binder: Binder, filter: BinderFilter, sort: BinderSort, measures: BinderMeasures, slots = FIVE_MAX): BinderEntry[] {
  const five = new Set(activeFive(binder, slots));
  const shown = binder.designs.filter((entry) => filter === "all" || (filter === "five" ? five.has(entry.uid) : entry.design.kind === filter));
  if (sort === "name") return [...shown].sort((left, right) => left.design.name.localeCompare(right.design.name) || right.serial - left.serial);
  if (sort === "newest") return [...shown].sort(newestFirst);
  const measure = measures[sort];
  const direction = sort === "cost" ? 1 : -1;
  return [...shown].sort((left, right) => direction * (measure(left) - measure(right)) || newestFirst(left, right));
}

// ---------- Export and import ----------

export const binderFileName = (now: Date) => `dojo-deckbuilder-forge-binder-${now.toISOString().slice(0, 10)}.json`;

/** The binder as a file: every design and the Forge Five, without pictures (they stay on this device). */
export function exportBinder(binder: Binder, now: string): BinderFile {
  return {
    format: BINDER_FILE_FORMAT, v: 3, exportedAt: now,
    designs: binder.designs.map(({ serial: _serial, notice: _notice, ...entry }) => ({ ...entry, design: { ...entry.design, picture: null } })),
    five: [...binder.five],
  };
}

type ImportResult = { binder: Binder; imported: number; duplicates: number; unknown: number };

/** Why a design from a file cannot join the binder: it names an effect or a type this version of the Forge doesn't know. */
function unknownToThisForge(raw: Partial<ForgeDesign> | undefined): boolean {
  if (!raw || typeof raw !== "object") return true;
  if (!FORGE_KINDS.includes(raw.kind as ForgeKind)) return true;
  const offered = new Set(effectsFor(raw.kind as ForgeKind).map((effect) => effect.id));
  if ((Array.isArray(raw.effects) ? raw.effects : []).some((entry) => !offered.has(String(entry?.id)))) return true;
  return customCardProblems(FORGE_MENU, specOf(cleanDesign(raw))).length > 0;
}

/**
 * Merge a binder file into the binder. Every design is checked against the menu; a design already in the binder is
 * skipped; a uid already taken gets a new one. Imported designs take the next serials, oldest first. When the binder's
 * Forge Five is empty, the file's Forge Five fills its `slots` open slots. Throws a player-facing message when the
 * file is not a binder.
 */
export function importBinder(binder: Binder, text: string, { now, random, slots = FIVE_MAX }: { now: string; random: () => number; slots?: number }): ImportResult {
  if (text.length > MAX_FILE_BYTES) throw new Error("That file is too large to be a Forge binder.");
  let file: Partial<BinderFile>;
  try { file = JSON.parse(text); } catch { throw new Error("That file is not a Forge binder."); }
  if (file?.format !== BINDER_FILE_FORMAT || !Array.isArray(file.designs)) throw new Error("That file is not a Forge binder.");
  const known = new Set(binder.designs.map((entry) => designKey(entry.design, false)));
  const uids = new Set(binder.designs.map((entry) => entry.uid));
  const renamed = new Map<string, string>();
  const added: BinderEntry[] = [];
  let duplicates = 0, unknown = 0;
  let serial = binder.nextSerial;
  for (const raw of [...file.designs].reverse()) {
    if (unknownToThisForge(raw?.design)) { unknown += 1; continue; }
    const design = { ...cleanDesign(raw.design), picture: null };
    const key = designKey(design, false);
    if (known.has(key)) { duplicates += 1; continue; }
    known.add(key);
    const wanted = String(raw.uid ?? "");
    const uid = UID.test(wanted) && !uids.has(wanted) ? wanted : newUid(random, uids);
    uids.add(uid);
    renamed.set(wanted, uid);
    const at = (value: unknown) => typeof value === "string" && value ? value : now;
    added.unshift({ uid, serial: serial++, createdAt: at(raw.createdAt), updatedAt: at(raw.updatedAt), design, origin: "import" });
  }
  const fileFive = (Array.isArray(file.five) ? file.five : []).map((uid) => renamed.get(String(uid))).filter((uid): uid is string => Boolean(uid));
  const five = binder.five.length ? binder.five : fileFive.slice(0, Math.min(slots, FIVE_MAX));
  return { binder: { ...binder, nextSerial: serial, designs: [...added, ...binder.designs], five }, imported: added.length, duplicates, unknown };
}

/** What an import did, in words. */
export function importMessage({ imported, duplicates, unknown }: Pick<ImportResult, "imported" | "duplicates" | "unknown">): string {
  const skipped = [duplicates && `${duplicates} already in your binder`, unknown && `${unknown} made with effects this version doesn't know`].filter(Boolean);
  return `Imported ${imported}${skipped.length ? `; skipped ${skipped.join(" and ")}` : ""}.`;
}
