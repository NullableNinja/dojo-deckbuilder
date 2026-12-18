// The Card Forge (#forge): design a card that really plays. A design is picked from a menu (content/card-forge.json):
// Attack, Defense or Kata, a zone and power where the type has them, and up to two effects with set amounts (status
// effects among them). Its Focus cost and rules text are written by the same engine code that builds it into a playable
// card (engine/custom-cards.mjs), so the card on screen is the card the engine plays. The name, flavor and art are
// yours: the art is a scene of cast and props you place (app/forge/forge-scene.ts), or your own picture. Designs are saved on
// this device and shared as a code in the link (without an uploaded picture, which stays on this device).
// Every design is a Second Printing card: the engine builds it as an effect program (engine/custom-cards.mjs). A
// `printing` field on an older design or share code (cut-over M7) is read past and dropped.
import menuJson from "../../content/card-forge.json" with { type: "json" };
import namesJson from "../../content/forge-names.json" with { type: "json" };
import { buildCustomProgramCard, customCardCost } from "../../engine/custom-cards.mjs";
import { cleanScene, sceneFromCast, type Scene } from "./forge-scene.ts";
import type { ProgramStep } from "../cards/card-summary.ts";
import { softFailure } from "../platform/soft-failure.ts";

export type ForgeKind = "Attack" | "Defense" | "Kata";
type ForgeEffect = { id: string; amount: number };
export type ForgeDesign = {
  v: 2;
  name: string; kind: ForgeKind; zone: string; power: number; effects: ForgeEffect[];
  flavor: string; scene: Scene; foil: boolean;
  /** An uploaded picture: a small data URL while on the desk, or `idb:<uid>` once the binder has stored it in
   * IndexedDB (app/forge/forge-pictures.ts). This device only; never in a share code or a binder file. */
  picture?: string | null;
};
export type MenuEffect = { id: string; kinds: string[]; label: string; min: number; max: number; weight: number; status?: string; help?: string; secondPrinting: { op: { action: string; target: string; status?: string; duration?: string }; text: string } };
/** A composition from the menu: plain data, cleaned before use. */
type MenuStage = { id: string; label: string; scene: Scene };
type ForgeMenu = {
  kinds: Record<ForgeKind, { stat: string | null; min: number; max: number; zone: boolean; minEffects?: number; secondPrinting: { trigger: string; label: string; timing: string } }>;
  zones: string[]; zoneCost?: Record<string, number>; maxEffects: number; maxCost: number; focusValue: number; effects: MenuEffect[];
  backdrops: { id: string; label: string }[]; stagePresets: MenuStage[];
};
export const FORGE_MENU = menuJson as unknown as ForgeMenu;
/** FNV-1a, 32 bits, as 8 hex digits: a short, stable fingerprint of a text. */
function fingerprint(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, "0");
}
/**
 * A fingerprint of everything the menu prices and allows. It changes whenever a menu update could re-price or clamp a
 * saved card, so the binder can tell the player once ("Updated by the Forge", app/forge/forge-binder.ts).
 */
export const MENU_REVISION = fingerprint(JSON.stringify((({ kinds, zones, zoneCost, maxEffects, maxCost, focusValue, effects }) => ({ kinds, zones, zoneCost, maxEffects, maxCost, focusValue, effects }))(FORGE_MENU)));
export const FORGE_KINDS = Object.keys(FORGE_MENU.kinds) as ForgeKind[];
export const effectsFor = (kind: ForgeKind) => FORGE_MENU.effects.filter((effect) => effect.kinds.includes(kind));

/** A random name: a word from each of the three lists, the last one naming the card's type ("Unpaid Overtime Uppercut"). */
export function randomName(kind: ForgeKind, random: () => number = Math.random) {
  const names = namesJson as unknown as { first: string[]; second: string[]; finals: Record<ForgeKind, string[]> };
  const pick = (list: string[]) => list[Math.floor(random() * list.length) % list.length];
  for (let tries = 0; tries < 20; tries += 1) {
    const name = `${pick(names.first)} ${pick(names.second)} ${pick(names.finals[kind])}`;
    if (name.length <= LIMITS.name) return name;
  }
  return `${pick(names.second)} ${pick(names.finals[kind])}`;
}

const LIMITS = { name: 40, flavor: 140 } as const;
/** Text cut to `max` UTF-16 units (an input's maxLength), never leaving half of a character (an emoji) at the end. */
const clip = (value: unknown, max: number) => String(value ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, max).replace(/[\ud800-\udbff]$/, "");
const clamp = (value: unknown, min: number, max: number) => Math.max(min, Math.min(max, Math.round(Number(value) || min)));

export function blankDesign(): ForgeDesign {
  return { v: 2, name: "Unpaid Overtime Uppercut", kind: "Attack", zone: "High", power: 3, effects: [{ id: "draw", amount: 1 }], flavor: "Clocked out. Swung anyway.", scene: sceneFromCast(["ILL-ALICE", "ILL-DUMMY"]), foil: false, picture: null };
}

/** An uploaded picture as a data URL, or a binder's stored picture ref; anything else is dropped. */
const cleanPicture = (picture: unknown) => typeof picture === "string" && ((picture.startsWith("data:image/") && picture.length < 400_000) || /^idb:[A-Z0-9]{8}$/.test(picture)) ? picture : null;

type Legacy = { designType?: string; rail?: { label?: string; value?: string }[]; cast?: string[] };
/** Keep a design within the menu, whatever it came from (a share code, an old free-text design, an old save). */
export function cleanDesign(raw: (Partial<ForgeDesign> & Legacy) | null | undefined): ForgeDesign {
  const base = blankDesign();
  if (!raw || typeof raw !== "object") return base;
  // Designs from before the menu (free rules text) keep their name, flavor and art, and start from a plain card.
  const legacyKind = raw.designType === "Defense" ? "Defense" : raw.designType ? "Attack" : undefined;
  const kind: ForgeKind = FORGE_KINDS.includes(raw.kind as ForgeKind) ? raw.kind as ForgeKind : legacyKind ?? base.kind;
  const range = FORGE_MENU.kinds[kind];
  // Old saves and share codes are untrusted: a rail that is not a list of entries is ignored, never trusted to be one.
  const rail = (Array.isArray(raw.rail) ? raw.rail : []).filter((entry) => entry && typeof entry === "object");
  const legacyZone = rail.find((entry) => /zone/i.test(String(entry.label ?? "")))?.value;
  const legacyPower = rail[0]?.value;
  const zone = FORGE_MENU.zones.find((entry) => entry === raw.zone) ?? FORGE_MENU.zones.find((entry) => entry === legacyZone) ?? base.zone;
  const offered = effectsFor(kind);
  const effects: ForgeEffect[] = [];
  for (const entry of Array.isArray(raw.effects) ? raw.effects : []) {
    const effect = offered.find((candidate) => candidate.id === entry?.id);
    if (effect && !effects.some((chosen) => chosen.id === effect.id) && effects.length < FORGE_MENU.maxEffects) effects.push({ id: effect.id, amount: clamp(entry.amount, effect.min, effect.max) });
  }
  // A Kata needs an effect to do anything: a Kata with none starts with the first one on offer.
  if (effects.length < (range.minEffects ?? 0) && offered[0]) effects.push({ id: offered[0].id, amount: offered[0].min });
  return {
    v: 2,
    name: clip(raw.name ?? base.name, LIMITS.name).trim() || "Untitled",
    kind, zone, power: range.stat ? clamp(raw.power ?? legacyPower ?? 3, range.min, range.max) : 0, effects,
    flavor: clip(raw.flavor ?? "", LIMITS.flavor),
    // Designs from before scenes picked up to two cast members: they become a scene of the two, facing each other.
    scene: raw.scene ? cleanScene(raw.scene) : sceneFromCast(Array.isArray(raw.cast) ? raw.cast : []),
    foil: Boolean(raw.foil),
    picture: cleanPicture(raw.picture),
  };
}

/**
 * The design as the engine's card spec (engine/custom-cards.mjs). `uid` keeps several forged cards apart: a binder
 * design's own uid (app/forge/forge-binder.ts), or a slot number on the test bench.
 */
export const specOf = (design: ForgeDesign, uid: string | number = 1) => ({
  catalogId: `FORGE-${uid}`, name: design.name, kind: design.kind, effects: design.effects, flavor: design.flavor, art: { scene: design.scene },
  ...(FORGE_MENU.kinds[design.kind].zone ? { zone: design.zone, power: design.power } : {}),
});
export const costOf = (design: ForgeDesign) => customCardCost(FORGE_MENU, specOf(design)) as number;
/** The card the engine builds for the design: the program card and its effect program. */
const builtCard = (design: ForgeDesign) => buildCustomProgramCard(FORGE_MENU, specOf(design)) as { card: { fpCost: number; focusValue: number; rulesText: string; triggerLabel?: string }; program: ProgramStep[] };
export const rulesOf = (design: ForgeDesign) => builtCard(design).card.rulesText;
/** A kind's trigger label as a card prints it ("ON HIT"). */
const triggerLabelOf = (kind: ForgeKind) => FORGE_MENU.kinds[kind]?.secondPrinting.label.toUpperCase();

/** The design as a CardFace card: the very card the engine builds, with your art (`pictureUrl`: a stored picture, loaded). */
export function faceOf(design: ForgeDesign, pictureUrl?: string | null) {
  const { card, program } = builtCard(design);
  return {
    catalogId: "FORGE", name: design.name, designType: design.kind, fpCost: card.fpCost, focusValue: card.focusValue,
    rail: railOf(design.kind, String(design.power), design.zone),
    triggerLabel: design.effects.length ? card.triggerLabel ?? triggerLabelOf(design.kind) : null, limitLabel: null, rulesText: card.rulesText, flavorText: design.flavor || null,
    art: { scene: design.scene }, artUrl: pictureUrl ?? (design.picture?.startsWith("data:") ? design.picture : null), series: "Card Forge",
    // Its own program, so the compact face's one-line effect is read from the card itself (app/cards/card-summary.ts).
    program,
  };
}

/** A design as a card face, with its stored picture once loaded (`pictures` by uid), else any inline one. */
export const faceFor = (design: ForgeDesign, pictures: Record<string, string>) => faceOf(design, design.picture?.startsWith("idb:") ? pictures[design.picture.slice(4)] ?? null : undefined);

/** The stat rail: power and zone for an Attack or Defense; a Kata names its timing instead. */
function railOf(kind: ForgeKind, power: string, zone: string | null | undefined) {
  if (!FORGE_MENU.kinds[kind]?.zone) return [{ label: "Kata", value: "Your turn", role: "power" }];
  return [{ label: kind === "Attack" ? "Power" : "Guard", value: power, role: "power" }, { label: "Zone", value: zone ?? "", role: "zone" }];
}

/** A forged card as the engine dealt it (engine/custom-cards.mjs), as a CardFace card for the mat. */
export function faceOfDealt(card: { catalogId: string; name: string; subtype?: string; triggerLabel?: string | null; fpCost?: number | string; focusValue?: number | string; zone?: string | null; stats?: Record<string, string>; rulesText?: string | null; flavorText?: string | null; art?: { scene?: Scene } }) {
  const kindName = (card.subtype ?? "Attack") as ForgeKind;
  const kind = FORGE_MENU.kinds[kindName];
  return {
    catalogId: card.catalogId, name: card.name, designType: kindName, fpCost: Number(card.fpCost ?? 0), focusValue: Number(card.focusValue ?? 1),
    rail: railOf(kindName, kind?.stat ? card.stats?.[kind.stat] ?? "" : "", card.zone),
    triggerLabel: card.rulesText ? card.triggerLabel ?? (kind ? triggerLabelOf(kindName) : null) : null, limitLabel: null, rulesText: card.rulesText ?? "", flavorText: card.flavorText || null,
    art: { scene: cleanScene(card.art?.scene) }, artUrl: null, series: "Card Forge",
  };
}

// ---------- Share codes ----------

const toBase64Url = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (code: string) => new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0)));

/** A link-safe code for a design (an uploaded picture is left out). */
export function encodeDesign(design: ForgeDesign) {
  const { picture: _picture, ...rest } = cleanDesign(design);
  return `f2.${toBase64Url(JSON.stringify(rest))}`;
}
/** The longest design code read: far past any real design, short enough that a pasted blob is refused unread. */
export const DESIGN_CODE_LIMIT = 20_000;
/** A design from a code; old f1 codes (free rules text) still open, as a plain card with their name and art. */
export function decodeDesign(code: string): ForgeDesign | null {
  if (code.length > DESIGN_CODE_LIMIT || !/^f[12]\./.test(code)) return null;
  try {
    const raw = JSON.parse(fromBase64Url(code.slice(3)));
    return raw && typeof raw === "object" && !Array.isArray(raw) ? cleanDesign(raw) : null;
  } catch (error) { softFailure("forge: design code", error); return null; }
}

// ---------- Test matches ----------

/** How many binder designs a binder test match deals, and how many copies of each. */
export const BINDER_MATCH = { designs: 6, copies: 2 };
