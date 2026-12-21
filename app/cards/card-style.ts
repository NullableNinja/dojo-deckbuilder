// How this player's digital cards are drawn (docs/card-faces-plan.md, section 4): the card FACE they picked in
// Personal settings (account-wide, opened by Clearance Level) and the PRINT of each card (their default print, or
// one picked for that card, as far as the card's stamps have opened it). The rules live in app/cards/card-style-rules.ts;
// this module keeps them in the save and serves them to React. Presentation only.
import { useSyncExternalStore } from "react";
import { careerStore, economy, type StampRung } from "../career/career";
import { nextStamp, stampOf, stampsOf } from "../../engine/economy/card-stamps.mjs";
import { defineRecord } from "../platform/save-record.ts";
import { CARD_PRINTS, faceUnlocked, migrateFaceRecord, parseFaceRecord, printOf, wornFace, type CardFaceStyle, type CardPrint, type FaceAccess, type FaceRecord } from "./card-style-rules.ts";

import { saveKey } from "../platform/save-manifest.ts";
export { CARD_FACES, CARD_PRINTS, faceIdOf, faceRequirement, faceUnlocked, printOf, type CardFaceStyle, type CardPrint } from "./card-style-rules.ts";

/** What each print is written as, so an older build that reads the same save still understands it. */
const STORED: Record<CardPrint, string> = { plain: "proof", index: "index", comic: "comic", poster: "poster" };
const asText = (text: string) => text;

const faceRecord = defineRecord<FaceRecord>({ label: "card face setting", key: saveKey("paper-fu-card-face-v1"), version: 1, deserialize: asText, parse: (text) => parseFaceRecord(text as string), empty: () => migrateFaceRecord(null, false) });
/** Kept from the one-tier setting: it now holds the default print ("proof" stays the plain print, for older builds). */
const defaultPrintRecord = defineRecord<CardPrint>({ label: "card layout setting", key: saveKey("paper-fu-card-layout-v1"), version: 1, deserialize: asText, serialize: (print) => STORED[print], parse: printOf, empty: () => "plain" });
/** Per-card picks, written in their stored spelling; unknown prints are dropped on read. */
const picksRecord = defineRecord<Record<string, CardPrint>>({ label: "card picks list",
  key: saveKey("paper-fu-card-picks-v1"),
  version: 1,
  parse: (saved) => Object.fromEntries(Object.entries(saved as Record<string, unknown>).flatMap(([key, value]) => { const print = printOf(value); return print ? [[key, print]] : []; })),
  serialize: (picks) => JSON.stringify(Object.fromEntries(Object.entries(picks).map(([card, value]) => [card, STORED[value]]))),
  empty: () => ({}),
});

const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => { listeners.add(listener); const off = careerStore.subscribe(listener); return () => { listeners.delete(listener); off(); }; };

// ---------- The face (account-wide) ----------

let faceCache: FaceRecord | null = null;
/** A save with history keeps today's face open: a career with Merit, a saved default style or saved per-card picks. */
function hasHistory() {
  const state = careerStore.get().state;
  return Boolean(defaultPrintRecord.raw() || picksRecord.raw() || (state && state.merit > 0));
}
/** The face record, migrating the save once (app/cards/card-style-rules.ts, migrateFaceRecord). */
function readFaceRecord(): FaceRecord {
  if (faceCache) return faceCache;
  const stored = faceRecord.peek();
  faceCache = migrateFaceRecord(stored, stored ? false : hasHistory());
  if (!stored) faceRecord.write(faceCache); // false when storage is blocked: lasts this visit
  return faceCache;
}
function saveFaceRecord(next: FaceRecord) {
  faceCache = next;
  faceRecord.write(next); // false when storage is blocked: lasts this visit
  notify();
}

/** Who is choosing: their level, the grandfathered Case File, and Open Dojo (or no records), where every face is open. */
function faceAccess(): FaceAccess {
  const snapshot = careerStore.get();
  const state = snapshot.status === "career" ? snapshot.state : null;
  const everything = !state || Boolean(state.openDojo);
  return { level: state ? economy.levelFor(state.merit) : 1, caseFileGranted: readFaceRecord().caseFileGranted, everything };
}
const readCardFace = () => readFaceRecord().face;
export function saveCardFace(face: CardFaceStyle) {
  if (!faceUnlocked(face, faceAccess())) return false;
  saveFaceRecord({ ...readFaceRecord(), face });
  return true;
}
/** The one-time note for players who had the old face: true once, then never again. */
export function takeCaseFileNotice() {
  const record = readFaceRecord();
  if (record.noticeShown) return false;
  saveFaceRecord({ ...record, noticeShown: true });
  return true;
}

const faceVersion = () => { const record = readFaceRecord(); const access = faceAccess(); return `${record.face}|${record.caseFileGranted}|${access.level}|${access.everything}`; };
/** The face cards are drawn in now: the chosen one while it is open, else Standard Issue. */
export function useCardFace(): CardFaceStyle {
  useSyncExternalStore(subscribe, faceVersion, () => "");
  return wornFace(readCardFace(), faceAccess());
}
/** The face the player chose (it may be locked on this save) and the access that decides what is open. */
export function useFaceChoice() {
  useSyncExternalStore(subscribe, faceVersion, () => "");
  const access = faceAccess();
  return { chosen: readCardFace(), worn: wornFace(readCardFace(), access), access };
}

// ---------- The print (per card, opened by card stamps) ----------

let defaultPrint: CardPrint | null = null;
function readDefaultPrint(): CardPrint {
  return defaultPrint ??= defaultPrintRecord.read();
}
export function saveDefaultPrint(print: CardPrint) {
  defaultPrint = print;
  defaultPrintRecord.write(print); // false when storage is blocked: lasts this visit
  notify();
}
export function useDefaultPrint(): CardPrint {
  return useSyncExternalStore(subscribe, readDefaultPrint, () => "plain");
}

let picks: Record<string, CardPrint> | null = null;
function readPicks() {
  if (picks) return picks;
  return picks = picksRecord.read();
}
/** Choose the print for one card (by stamp key). */
export function pickCardPrint(key: string, print: CardPrint) {
  picks = { ...readPicks(), [key]: print };
  picksRecord.write(picks); // false when storage is blocked: lasts this visit
  notify();
}

export type CardLook = { face: CardFaceStyle; print: CardPrint; foil: boolean; stamp: StampRung | null; unlocked: CardPrint[]; next: { rung: StampRung; plays: number; wins: number } | null; everything: boolean };

/**
 * How one card is drawn for this player: the face they wear, and their print for it (else their default print) as
 * long as the card's stamps have opened that print (the plain print always is); the foil once it is held in foil.
 * Without a career (Open Dojo, or a browser that keeps no records) every print is open, and nothing is stamped.
 */
function cardLook(key: string, wanted: CardPrint = readDefaultPrint()): CardLook {
  const face = wornFace(readCardFace(), faceAccess());
  const snapshot = careerStore.get();
  const state = snapshot.status === "career" ? snapshot.state : null;
  const ladder = economy.stampLadder as StampRung[];
  const choice = readPicks()[key] ?? wanted;
  if (!state || state.openDojo) return { face, print: choice, foil: false, stamp: null, unlocked: CARD_PRINTS.map((print) => print.id), next: null, everything: true };
  const entry = state.usage?.[key];
  const reached = stampsOf(entry, ladder) as StampRung[];
  const unlocked = [...new Set<CardPrint>(["plain", ...reached.map((rung) => printOf(rung.unlocks)).filter((print): print is CardPrint => print !== null)])];
  return { face, print: unlocked.includes(choice) ? choice : "plain", foil: (state.foils ?? []).includes(key), stamp: stampOf(entry, ladder) as StampRung | null, unlocked, next: nextStamp(entry, ladder) as CardLook["next"], everything: false };
}

/** cardLook, kept current as the career, the picks, the face and the default print change. */
export function useCardLook(key: string | undefined): CardLook | null {
  const fallback = useDefaultPrint();
  useSyncExternalStore(subscribe, () => `${readPicks()[key ?? ""] ?? ""}|${careerStore.get().state?.usage?.[key ?? ""]?.plays ?? 0}|${(careerStore.get().state?.foils ?? []).length}|${fallback}|${faceVersion()}`, () => "");
  return key ? cardLook(key, fallback) : null;
}

/** The card every style preview shows: a copy of a Second Printing Attack with finished art (content/editions/second-printing/cards.json). */
export const SAMPLE_CARD = {"catalogId":"DDB-ATK-CORE-008","id":"PF-A008","name":"Budget-Cut Backfist","cardType":"Technique","designType":"Attack","fpCost":4,"focusValue":1,"zone":"High","rail":[{"label":"Power","value":2,"role":"power"},{"label":"Zone","value":"High","role":"zone"}],"triggerLabel":"ON PLAY","limitLabel":"ONCE / TURN","rulesText":"As you play this: choose one: gain 1 Focus; or this strike gets +1 Power. Once per turn.","flavorText":"A smaller impact. A larger operating margin.","art":{"castIds":["ILL-BOB","ILL-DUMMY"]}};
