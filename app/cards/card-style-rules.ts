// Card styles in two tiers (docs/card-faces-plan.md, section 4): an account-wide card FACE (a whole reading system,
// unlocked by Clearance Level, content/cosmetics.json `cardFaces`, read from the site's blurb-free copy) and a per-card PRINT (a paper treatment, unlocked
// by the card's stamps, content/card-stamps.json). This module is the pure part: which faces exist and are open,
// how the old one-tier "card layout" values read as prints, and the one-time migration of a save. The store and the
// React hooks are in app/cards/card-style.ts.
import catalog from "../data/cosmetics-catalog.json" with { type: "json" };
import { isUnlocked, requirementLabel, type Cosmetic } from "../collection/cosmetics.ts";
import { softFailure } from "../platform/soft-failure.ts";

export type CardFaceStyle = "standard" | "case-file" | "two-faces";
export type CardPrint = "plain" | "index" | "comic" | "poster";
type FaceOption = Cosmetic & { id: `card-face:${CardFaceStyle}` };

export const CARD_FACES = catalog.cardFaces as FaceOption[];
export const faceIdOf = (option: FaceOption) => option.id.slice("card-face:".length) as CardFaceStyle;
const isCardFace = (value: unknown): value is CardFaceStyle => CARD_FACES.some((option) => faceIdOf(option) === value);
const faceOption = (face: CardFaceStyle) => CARD_FACES.find((option) => faceIdOf(option) === face)!;

export const CARD_PRINTS: { id: CardPrint; name: string; blurb: string }[] = [
  { id: "plain", name: "Plain", blurb: "The face as issued: no extra paper treatment." },
  { id: "index", name: "Index Card", blurb: "A ruled index card: typed rules, a taped photo and a rubber-stamp cost." },
  { id: "comic", name: "Comic Panel", blurb: "Ink borders and halftone dots: a caption box, a starburst cost and the rules in a speech bubble." },
  { id: "poster", name: "Fight Poster", blurb: "The art runs to the edges, the name goes big, and the rules ride on a paper slip." },
];

/**
 * A stored layout value as a print. The one-tier setting called the plain look "proof" (Case File); the stamp
 * ladder still says `"unlocks": "proof"` for its first rung, which is the always-open plain print.
 */
export function printOf(value: unknown): CardPrint | null {
  if (value === "proof") return "plain";
  return CARD_PRINTS.some((print) => print.id === value) ? value as CardPrint : null;
}

/** The face record kept in the save (`paper-fu-card-face-v1`). */
export type FaceRecord = { face: CardFaceStyle; caseFileGranted: boolean; noticeShown: boolean };

export function parseFaceRecord(raw: string | null): FaceRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<FaceRecord>;
    if (!isCardFace(value.face)) return null;
    return { face: value.face, caseFileGranted: Boolean(value.caseFileGranted), noticeShown: Boolean(value.noticeShown) };
  } catch (error) { softFailure("card face record unreadable", error); return null; }
}

/**
 * The one-time move to two tiers. Everyone's face becomes Standard Issue (the owner's direction). A save that
 * already has history (a career with Merit, a saved default style or saved per-card picks) keeps the Case File face
 * open whatever its level, so nobody loses the look they had. Idempotent: an existing record is returned unchanged,
 * and the old keys are never rewritten, so an older build opening the same save keeps working.
 */
export function migrateFaceRecord(existing: FaceRecord | null, hasHistory: boolean): FaceRecord {
  return existing ?? { face: "standard", caseFileGranted: hasHistory, noticeShown: !hasHistory };
}

/** Who is asking: their Clearance Level, the grandfathered Case File, and whether everything is open (Open Dojo). */
export type FaceAccess = { level: number; caseFileGranted: boolean; everything: boolean };

const NO_KATA = { solved: 0, clean: 0 };
const NO_JOBS = { ledger: 0 };
export function faceUnlocked(face: CardFaceStyle, access: FaceAccess): boolean {
  if (access.everything || face === "standard") return true;
  if (face === "case-file" && access.caseFileGranted) return true;
  return isUnlocked(faceOption(face), access.level, NO_KATA, NO_JOBS);
}
/** The face actually drawn: the chosen one while it is open, else Standard Issue. */
export const wornFace = (chosen: CardFaceStyle, access: FaceAccess): CardFaceStyle => faceUnlocked(chosen, access) ? chosen : "standard";
/** What still opens a locked face, in the Wardrobe's words ("Level 6"). */
export const faceRequirement = (face: CardFaceStyle) => requirementLabel(faceOption(face));
