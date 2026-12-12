// The shape language (docs/card-faces-plan.md, section 2): one map from a card's family to the parts of its frame.
// The family comes from the card's designType, never from its ID or name. Each family carries five cues inside the
// strip a right-over-left fan leaves visible: badge silhouette, card silhouette, spine pattern, spine word and,
// last, colour. Pure data, so the faces, the tests and the art swap (step 8) all read the same table.
//
// The badge and icon shapes are placeholders until the hand-drawn files arrive (app/assets/card-frame/). Each is a
// single-colour path used as a CSS mask, so a delivered SVG replaces its entry here with no layout change.

export type Family =
  | "attack" | "defense" | "kata" | "weapon" | "armor" | "gear" | "consumable" | "reaction" | "junk"
  | "combo" | "location" | "fighter" | "boss";
type BadgeShape = "burst" | "shield" | "ribbon" | "tag" | "stub" | "seal" | "pin" | "crest" | "plain";
type Silhouette = "clipped" | "arched" | "scroll" | "ticket" | "torn-ticket" | "belt" | "id" | "sheet";
type SpinePattern = "slashes" | "double-rule" | "dots" | "stitches" | "belt-stripes" | "tatami" | "none";
/** The colour token group a family paints with (--pf-type-<colour> in app/ui/globals.css). */
type TypeColour = "attack" | "defense" | "kata" | "item" | "combo" | "character" | "plain";
type FrameIcon = "enso" | "blade" | "plate" | "gear" | "cup" | "bolt" | "crumple" | "knot" | "pin" | "person" | "sheet";

export type CardFrame = {
  family: Family;
  badge: BadgeShape;
  silhouette: Silhouette;
  spine: SpinePattern;
  colour: TypeColour;
  /** The icon in the badge when the family has no badge number, and beside the number at read size. */
  icon: FrameIcon;
  /** Whether the badge holds the card's key number (Attack, Defense, Weapon, Armor). A family property, never a card's. */
  numbered: boolean;
};

const frame = (family: Family, badge: BadgeShape, silhouette: Silhouette, spine: SpinePattern, colour: TypeColour, icon: FrameIcon, numbered = false): CardFrame =>
  ({ family, badge, silhouette, spine, colour, icon, numbered });

export const FRAMES: Readonly<Record<Family, CardFrame>> = {
  attack: frame("attack", "burst", "clipped", "slashes", "attack", "sheet", true),
  defense: frame("defense", "shield", "arched", "double-rule", "defense", "sheet", true),
  kata: frame("kata", "ribbon", "scroll", "dots", "kata", "enso"),
  weapon: frame("weapon", "tag", "ticket", "stitches", "item", "blade", true),
  armor: frame("armor", "tag", "ticket", "stitches", "item", "plate", true),
  gear: frame("gear", "tag", "ticket", "stitches", "item", "gear"),
  consumable: frame("consumable", "stub", "torn-ticket", "stitches", "item", "cup"),
  reaction: frame("reaction", "stub", "torn-ticket", "stitches", "item", "bolt"),
  junk: frame("junk", "stub", "torn-ticket", "stitches", "item", "crumple"),
  combo: frame("combo", "seal", "belt", "belt-stripes", "combo", "knot"),
  location: frame("location", "pin", "sheet", "none", "plain", "pin"),
  fighter: frame("fighter", "crest", "id", "tatami", "character", "person"),
  boss: frame("boss", "plain", "sheet", "none", "plain", "sheet"),
};

const FAMILY_OF_TYPE: Readonly<Record<string, Family>> = {
  Attack: "attack", Defense: "defense", Kata: "kata", Consumable: "consumable", Weapon: "weapon", Armor: "armor", Gear: "gear",
  "Reaction Item": "reaction", "Learned Combo": "combo", Location: "location", Fighter: "fighter", Junk: "junk",
  "Boss Attack": "boss", "Boss Defense": "boss", "Boss Technique": "boss", "Boss Profile": "boss", "Boss Stage": "boss",
};

/** A card's family from its designType; an unknown type reads as Gear, the plainest item. */
export const familyOf = (designType: string): Family => FAMILY_OF_TYPE[designType] ?? "gear";
export const frameOf = (designType: string): CardFrame => FRAMES[familyOf(designType)];

/** The word the spine prints: the designType in capitals, with the two long names shortened for the spine only. */
export function spineWord(designType: string) {
  const short: Record<string, string> = { "Learned Combo": "Combo", "Reaction Item": "Reaction" };
  return (short[designType] ?? (familyOf(designType) === "boss" ? "Boss" : designType)).toUpperCase();
}

// ---------- Placeholder shapes (viewBox 0 0 40 42 for badges, 0 0 24 24 for icons; single colour, no strokes) ----------

const star = (points: number, outer: number, inner: number, cx: number, cy: number) =>
  Array.from({ length: points * 2 }, (_, index) => {
    const radius = index % 2 ? inner : outer;
    const angle = (Math.PI * index) / points - Math.PI / 2;
    return `${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`;
  }).join(" L");

export const BADGE_PATHS: Readonly<Record<BadgeShape, string>> = {
  burst: `M${star(12, 20.5, 15.6, 20, 21)} Z`,
  shield: "M2 2 H38 V18 C38 30 30 37 20 41.5 C10 37 2 30 2 18 Z",
  ribbon: "M3 0 H37 V41.5 L20 33 L3 41.5 Z",
  tag: "M9 1.5 H31 L38.5 9 V41 H1.5 V9 Z M20 5.7 A2.8 2.8 0 1 0 20.01 5.7 Z",
  stub: "M2 2 H38 V15.5 A5.5 5.5 0 0 0 38 26.5 V40 H2 V26.5 A5.5 5.5 0 0 0 2 15.5 Z",
  seal: `M${star(18, 20.5, 18.2, 20, 21)} Z`,
  crest: "M12 1 H28 L39 12 V30 L28 41 H12 L1 30 V12 Z",
  pin: "M20 1 C30 1 37 8 37 17 C37 27 27 34 20 41.5 C13 34 3 27 3 17 C3 8 10 1 20 1 Z",
  plain: "M3 3 H37 V39 H3 Z",
};

export const ICON_PATHS: Readonly<Record<FrameIcon, string>> = {
  enso: "M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21Zm0 5.2a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6Z",
  blade: "M21.6.8 23.2 2.4 11.4 15.6 8.4 12.6Z M4.6 11.2 6.2 9.6 14.4 17.8 12.8 19.4Z M8.2 14.6 9.4 15.8 3.2 22 1 22.8 2 20.8Z",
  plate: "M6.5 1.5H9a3 3 0 0 0 6 0h2.5l5 4.5-3.5 4.4V22.5H5V10.4L1.5 6Z",
  gear: "M10 1h4l.6 3 2.4 1.4 2.9-1 2 3.4-2.3 2a6 6 0 0 1 0 2.4l2.3 2-2 3.4-2.9-1L14.6 20l-.6 3h-4l-.6-3L7 18.6l-2.9 1-2-3.4 2.3-2a6 6 0 0 1 0-2.4l-2.3-2 2-3.4 2.9 1L9.4 4Zm2 7.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  cup: "M3 6.5h14v5.5a7 7 0 0 1-14 0Z M17 8.3h1.6a3.6 3.6 0 0 1 0 7.2h-2.1l.7-2.3h1.4a1.3 1.3 0 0 0 0-2.6H17Z M2 20.6h16v2.4H2Z M8 1h2v4H8Zm4 1h2v3h-2Z",
  bolt: "M13 1 4 13.5h6.5L9 23l11-13.5h-6.6Z",
  crumple: "M5 6 10 4 13 7 18 5 19 11 16 14 19 18 12 20 9 17 5 19 6 12Z",
  knot: "M1 3.5h5.5l7.5 8.5-7.5 8.5H1L8.5 12Z M10 3.5h5.5L23 12l-7.5 8.5H10l7.5-8.5Z",
  pin: "M12 1a8 8 0 0 1 8 8c0 6-8 14-8 14S4 15 4 9a8 8 0 0 1 8-8Zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  person: "M12 1.5a5.2 5.2 0 1 1 0 10.4 5.2 5.2 0 0 1 0-10.4Z M2 23c0-6 4.4-9.6 10-9.6S22 17 22 23Z",
  sheet: "M4 2h11l5 5v15H4Z",
};

/** A shape as a CSS mask image (a data URL), so a delivered SVG file can take its place unchanged. */
function maskUrl(path: string, viewBox: string, fit: "stretch" | "contain" = "stretch") {
  const aspect = fit === "stretch" ? "none" : "xMidYMid meet";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}' preserveAspectRatio='${aspect}'><path fill-rule='evenodd' d='${path}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
export const badgeMask = (shape: BadgeShape) => maskUrl(BADGE_PATHS[shape], "0 0 40 42");
export const iconMask = (icon: FrameIcon) => maskUrl(ICON_PATHS[icon], "0 0 24 24", "contain");
