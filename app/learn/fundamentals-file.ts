// The Fundamentals as a case file (app/learn/fundamentals-page.tsx): one exhibit per examiner (A to D), then the
// certificate. The file opens on the first exam not yet passed; when the player comes back having passed one, it
// turns from that exhibit to the next. Pure decisions plus the one note it keeps for the visit: which exams were
// passed when the file was last open, so a new pass can be told apart from an old one.
import { certified, EXAMINERS, examOpen, type FundamentalsProgress } from "./fundamentals.ts";
import { visitStorage } from "../platform/save-store.ts";
import { defineRecord } from "../platform/save-record.ts";

import { saveKey } from "../platform/save-manifest.ts";
/** Page ids, in order: the four examiners, then the certificate. */
export const CERTIFICATE = "certificate";
export const FILE_PAGES = [...EXAMINERS.map((examiner) => examiner.id), CERTIFICATE];
export const CERTIFICATE_PAGE = EXAMINERS.length;

export type ExhibitState = "passed" | "open" | "sealed";

/** Exhibit A for the first examiner, B for the second, and so on. */
export const exhibitLetter = (index: number) => String.fromCharCode(65 + index);

const isPassed = (progress: FundamentalsProgress, index: number) => Boolean(progress.passed[EXAMINERS[index].id]);

/** A page is passed (the exam, or every exam for the certificate), open to take, or sealed until the one before it. */
export function exhibitState(progress: FundamentalsProgress, index: number): ExhibitState {
  const passed = index === CERTIFICATE_PAGE ? certified(progress) : isPassed(progress, index);
  if (passed) return "passed";
  return examOpen(progress, index) ? "open" : "sealed";
}

/** What a sealed page is waiting for: "Sealed until Alice signs off". */
export const sealedUntil = (index: number) => `Sealed until ${EXAMINERS[index - 1].name} signs off`;

/** The page the file opens on: the first exam not yet passed, or the certificate once all four are. */
export function openingPage(progress: FundamentalsProgress) {
  const next = EXAMINERS.findIndex((_, index) => !isPassed(progress, index));
  return next < 0 ? CERTIFICATE_PAGE : next;
}

export type FileShift = { from: number; to: number };

/**
 * The page turn owed after a pass: from the exam passed since the file was last open to the page that opens now.
 * Nothing when the file was not open earlier this visit (`seenPassed` null) or nothing new was passed.
 */
export function fileShift(progress: FundamentalsProgress, seenPassed: readonly string[] | null): FileShift | null {
  if (!seenPassed) return null;
  const from = EXAMINERS.reduce((latest, examiner, index) => progress.passed[examiner.id] && !seenPassed.includes(examiner.id) ? index : latest, -1);
  const to = openingPage(progress);
  return from >= 0 && to > from ? { from, to } : null;
}

/** What the turn says to a screen reader: "Exhibit C, Bob: next exam", or the certificate. */
export function shiftAnnouncement(to: number) {
  return to === CERTIFICATE_PAGE ? "Certificate: all four exams passed" : `Exhibit ${exhibitLetter(to)}, ${EXAMINERS[to].name}: next exam`;
}

// ---------- The visit's note (sessionStorage; lost when the tab closes, which is the point) ----------

export const seenPassedRecord = defineRecord<string[]>({ label: "Fundamentals file note",
  key: saveKey("fundamentals-file-seen"),
  version: 1,
  parse: (seen) => Array.isArray(seen) ? seen.filter((id): id is string => typeof id === "string") : null,
  empty: () => [],
});

/** The exams that were passed when the file was last open this visit, or null when it was not open yet. */
export const readSeenPassed = (): string[] | null => seenPassedRecord.peek(visitStorage);

export function rememberSeenPassed(progress: FundamentalsProgress) {
  seenPassedRecord.write(Object.keys(progress.passed), visitStorage); // false when storage is blocked: no turn next time
}
