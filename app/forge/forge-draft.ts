// The Card Forge's unsaved draft, kept on this device so a closed tab, a reload or a phone that unloads the page loses
// nothing. Framework-free, so Node tests it: storage is passed in.
//
// Storage contract:
//   - The draft lives in localStorage under `paper-fu-forge-draft-v2`, written by the page at most every 500 ms while
//     the player edits. It holds the desk (the design, its starting point and the binder design it saves over) and when
//     it was written. An uploaded picture never rides inline: the page keeps it in IndexedDB under
//     `forge-draft-picture` (app/forge/forge-pictures.ts) and the record only says that there is one.
//   - The page offers the draft back ("Pick up where you left off") only when it differs from both a blank card and the
//     binder design it came from. A draft with nothing to offer is cleared, and saving clears it.
//   - Within one visit the desk also lives in sessionStorage (the same record), so a trip to the Card Library and back
//     opens straight onto it without asking.
import { blankDesign, cleanDesign, type ForgeDesign } from "./card-forge.ts";
import type { Binder, BinderOrigin } from "./forge-binder.ts";
import { isForgeStep, type ForgeStep } from "./forge-flow.ts";

import { SAVE_PREFIX } from "../platform/save-manifest.ts";
import { defineRecord, type SaveRecord } from "../platform/save-record.ts";
import { softFailure } from "../platform/soft-failure.ts";
const DRAFT_KEY = "paper-fu-forge-draft-v2";
/** The draft of one visit (sessionStorage): opened again without asking when the player comes back to the Forge. */
export const VISIT_KEY = "paper-fu-forge-desk-v2";
/** Where the earlier releases kept a visit's draft (sessionStorage, picture inline); read once, never written. */
const LEGACY_VISIT_KEY = "paper-fu-forge-draft";
const STORAGE_PREFIX = SAVE_PREFIX;
/** How long the page waits after an edit before writing the draft. */
export const DRAFT_WRITE_MS = 500;
const ORIGINS: BinderOrigin[] = ["share", "import", "template"];

/**
 * The desk as the page holds it: the draft, its editable starting point, the binder design it saves over, and the
 * builder step it was last on (so "Continue" opens there).
 */
export type Desk = { design: ForgeDesign; original: ForgeDesign; openUid: string | null; fromShare: boolean; origin?: BinderOrigin; step?: ForgeStep };
/** A desk as stored: designs without an inline picture, `picture` true when the draft has one in IndexedDB. */
export type DraftRecord = { v: 2; savedAt: string; desk: Desk; picture: boolean };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const isInline = (picture: string | null | undefined) => typeof picture === "string" && picture.startsWith("data:");
const withoutInline = (design: ForgeDesign): ForgeDesign => isInline(design.picture) ? { ...design, picture: null } : design;

/** A desk as a record to store, its inline picture left out (the page keeps that in IndexedDB). */
export function draftRecord(desk: Desk, now: string): DraftRecord {
  return { v: 2, savedAt: now, desk: { ...desk, design: withoutInline(desk.design), original: withoutInline(desk.original) }, picture: isInline(desk.design.picture) };
}

/** A stored desk, cleaned within the menu; null when it is not one. */
function cleanDesk(raw: Partial<Desk> | null | undefined): Desk | null {
  if (!raw || typeof raw !== "object" || !raw.design) return null;
  const design = cleanDesign(raw.design);
  const origin = ORIGINS.includes(raw.origin as BinderOrigin) ? { origin: raw.origin as BinderOrigin } : {};
  const step = isForgeStep(raw.step) ? { step: raw.step } : {};
  return { design, original: raw.original ? cleanDesign(raw.original) : design, openUid: typeof raw.openUid === "string" ? raw.openUid : null, fromShare: Boolean(raw.fromShare), ...origin, ...step };
}

/** A stored record, cleaned; null when there is none or it is broken. */
export function parseDraft(text: string | null): DraftRecord | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text);
    if (raw?.v !== 2) return null;
    const desk = cleanDesk(raw.desk);
    return desk ? { v: 2, savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "", desk, picture: raw.picture === true } : null;
  } catch (error) { softFailure("forge: draft record", error); return null; }
}

// One record per key: the device draft (DRAFT_KEY) and this visit's desk (VISIT_KEY) share the shape.
const draftRecords = new Map<string, SaveRecord<DraftRecord | null>>();
const draftRecordAt = (key: string) => {
  let record = draftRecords.get(key);
  if (!record) draftRecords.set(key, record = defineRecord<DraftRecord | null>({ label: "Card Forge draft", key: STORAGE_PREFIX + key, version: 2, deserialize: (text) => text, parse: (text) => parseDraft(text as string), empty: () => null }));
  return record;
};
const legacyVisitRecord = defineRecord<DraftRecord | null>({ label: "older Card Forge draft",
  key: STORAGE_PREFIX + LEGACY_VISIT_KEY,
  version: 1,
  parse: (raw) => { const desk = cleanDesk(raw as Partial<Desk> | null); return desk ? { v: 2, savedAt: "", desk, picture: false } : null; },
  empty: () => null,
});

/** The draft on this device, or null. Never throws. */
export const readDraftFrom = (storage: StorageLike | null, key = DRAFT_KEY): DraftRecord | null => draftRecordAt(key).read(storage);

/** The earlier releases' visit draft (picture inline), as a record. Never throws. */
export const readLegacyVisitFrom = (storage: StorageLike | null): DraftRecord | null => legacyVisitRecord.read(storage);

/** Write a record; `ok: false` when the browser would not keep it (storage full or blocked, a private window). */
export const writeDraftTo = (storage: StorageLike | null, record: DraftRecord, key = DRAFT_KEY): { ok: boolean } => ({ ok: draftRecordAt(key).write(record, storage) });

export function clearDraftFrom(storage: StorageLike | null, key = DRAFT_KEY): void {
  draftRecordAt(key).clear(storage); // false when storage is blocked: nothing was kept
}

const sameRules = (a: ForgeDesign, b: ForgeDesign) => JSON.stringify(withoutInline(cleanDesign(a))) === JSON.stringify(withoutInline(cleanDesign(b)));

/**
 * Whether a draft is worth offering back: it differs from a blank card and from the binder design it came from (an
 * uploaded picture counts as a difference). A draft of a binder design that is no longer in the binder is offered.
 */
export function draftWorthKeeping(record: Pick<DraftRecord, "desk" | "picture">, binder: Binder): boolean {
  const { design, openUid } = record.desk;
  if (record.picture) return true;
  if (sameRules(design, blankDesign())) return false;
  const saved = openUid ? binder.designs.find((entry) => entry.uid === openUid) : undefined;
  return !(saved && sameRules(design, saved.design));
}

/** What the Resume banner names: the draft's name and when it was last written (an ISO time the page words). */
export function draftOffer(record: DraftRecord, binder: Binder): { name: string; when: string } | null {
  if (!draftWorthKeeping(record, binder)) return null;
  return { name: record.desk.design.name, when: record.savedAt };
}

const blankDesk = (): Desk => { const design = blankDesign(); return { design, original: design, openUid: null, fromShare: false }; };

/**
 * What the desk opens with: a shared design from the link, else this visit's desk (a trip to the Card Library and back
 * opens straight onto it), else the blank design. `visitPicture`: this visit's desk had an uploaded picture, kept in
 * IndexedDB, to put back once loaded. `shared`: the card the link holds, or null when it holds none.
 */
export function openingDesk(code: string | undefined, session: StorageLike | null, decode: (code: string) => ForgeDesign | null): { desk: Desk; fromVisit: boolean; visitPicture: boolean; shared: ForgeDesign | null } {
  const shared = code ? decode(code) : null;
  if (shared) return { desk: { design: shared, original: shared, openUid: null, fromShare: true, origin: "share", step: "finish" }, fromVisit: false, visitPicture: false, shared };
  const visit = readDraftFrom(session, VISIT_KEY) ?? readLegacyVisitFrom(session);
  const opening = visit ? { desk: visit.desk, fromVisit: true, visitPicture: visit.picture } : { desk: blankDesk(), fromVisit: false, visitPicture: false };
  // A code that holds no card never presents this visit's desk (even one opened from an earlier link) as its card.
  return { ...opening, shared: null };
}

/** The draft to offer back on opening: none when this visit already has its desk open. */
export function draftToOffer(fromVisit: boolean, local: StorageLike | null, binder: Binder): DraftRecord | null {
  if (fromVisit) return null;
  const record = readDraftFrom(local);
  return record && draftOffer(record, binder) ? record : null;
}

/**
 * Keep this visit's desk in sessionStorage. While an earlier draft waits on the home (`pending`), a desk with nothing
 * in it is not kept: on the next opening it would count as this visit's desk, hide the draft and let it be cleared.
 */
export function writeVisitDesk(session: StorageLike | null, record: DraftRecord, pending: boolean, binder: Binder): void {
  if (pending && !draftWorthKeeping(record, binder)) return;
  writeDraftTo(session, record, VISIT_KEY);
}
