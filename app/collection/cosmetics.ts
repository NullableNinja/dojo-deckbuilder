// Cosmetics: card backs, mat frames, board tokens and titles earned on the Clearance Level track or the Kata Problems ladder
// (content/cosmetics.json), what is equipped on this device, and the attributes that let CSS dress the site.
// Presentation only. Home's first paint reads this module, so it reads the catalog without the blurbs (a generated
// slice, scripts/lib/shell-slices.mjs); app/collection/cosmetic-blurbs.ts reads those from the full file.
import { useSyncExternalStore } from "react";
import catalog from "../data/cosmetics-catalog.json" with { type: "json" };
import { kataTally, type KataTally } from "../learn/kata-progress.ts";
import { jobTally, type JobTally } from "../today/job-progress.ts";
import { examsPassed } from "../learn/fundamentals-progress.ts";
import { asObject, defineRecord } from "../platform/save-record.ts";
import { seriesName, seriesTally, type SeriesTally } from "./series-progress.ts";
import { entitlements, hasEntitlement } from "../platform/account-identity.ts";
import { grantedCosmetics } from "./granted-cosmetics.ts";

import { saveKey } from "../platform/save-manifest.ts";
/**
 * An item is paid by one of: a Clearance Level, Kata Problems solved, clean solves, different Job Board contracts
 * completed, a completed booster series (`series`), or every series of a printing (`printing`). A `retired` item can no
 * longer be earned (its series are no longer offered): careers that hold it keep it, nobody else sees it.
 */
export type Cosmetic = { id: string; name: string; level?: number; kata?: number; clean?: number; contracts?: number; exams?: number; series?: string; printing?: string; entitlement?: string; grant?: string; retired?: boolean };
export type Slot = "cardBack" | "matFrame" | "boardToken" | "title";
export type Equipped = Record<Slot, string>;
/** Every cosmetic by slot, in the Wardrobe's order. A board token is the piece that hops along the roguelike boards. */
export const COSMETICS: Record<Slot, Cosmetic[]> = { cardBack: catalog.cardBacks, matFrame: catalog.matFrames, boardToken: catalog.boardTokens, title: catalog.titles };
const SLOTS = Object.keys(COSMETICS) as Slot[];
export const SLOT_TITLE: Record<Slot, string> = { cardBack: "Card backs", matFrame: "Mat frames", boardToken: "Board tokens", title: "Titles" };
export const SLOT_NAME: Record<Slot, string> = { cardBack: "Card back", matFrame: "Mat frame", boardToken: "Board token", title: "Title" };
export const DIPLOMAS = catalog.diplomas as { belt: string; level: number; color: string }[];

/** Whether the player has earned an item: their level, the Kata tally on this device, their completed series, or a grant. */
export function isUnlocked(item: Cosmetic, level: number, tally: KataTally = kataTally(), jobs: Pick<JobTally, "ledger"> = jobTally(), series: SeriesTally = seriesTally(), granted: ReadonlySet<string> = grantedCosmetics()) {
  if (item.entitlement !== undefined) return hasEntitlement(item.entitlement);
  if (item.grant !== undefined) return granted.has(item.id);
  if (item.series !== undefined) return series.complete.has(item.series);
  if (item.printing !== undefined) return series.printings.has(item.printing);
  if (item.contracts !== undefined) return jobs.ledger >= item.contracts;
  if (item.exams !== undefined) return examsPassed() >= item.exams;
  if (item.kata !== undefined) return tally.solved >= item.kata;
  if (item.clean !== undefined) return tally.clean >= item.clean;
  return (item.level ?? Infinity) <= level;
}

/** Whether a player sees an item listed at all: an entitlement item (the Founder's), a granted one (the Internal
 * Audit's) or a retired one only by a player who holds it. */
export const listedFor = (item: Cosmetic, level: number, granted: ReadonlySet<string> = grantedCosmetics()) => (item.entitlement === undefined && item.grant === undefined && !item.retired) || isUnlocked(item, level, undefined, undefined, undefined, granted);

/** What still pays for a locked item, in the words the Wardrobe and the Kata ladder use. */
export function requirementLabel(item: Cosmetic) {
  if (item.contracts !== undefined) return `Complete ${item.contracts} different Job Board contracts`;
  if (item.exams !== undefined) return `Pass all ${item.exams} exams of The Fundamentals`;
  if (item.kata !== undefined) return `Solve ${item.kata} Kata Problems`;
  if (item.clean !== undefined) return `${item.clean} clean Kata solves`;
  if (item.series !== undefined) return `Complete the ${seriesName(item.series)} series`;
  if (item.printing !== undefined) return "Complete every booster series";
  return levelPositionLabel(item.level ?? 1);
}

/** A track position in words: 7 is "Level 7", 7.75 is "Level 7, three quarters of the way to 8". */
function levelPositionLabel(position: number) {
  const level = Math.floor(position);
  const quarter = Math.round((position - level) * 100);
  if (!quarter) return `Level ${level}`;
  return `Level ${level}, ${quarter === 25 ? "a quarter" : quarter === 50 ? "halfway" : "three quarters"}${quarter === 50 ? "" : " of the way"} to ${level + 1}`;
}

/** Every Kata reward in ladder order (solves first, then clean solves), with the slot each one fills. */
export const KATA_REWARDS = SLOTS
  .flatMap((slot) => COSMETICS[slot].filter((item) => item.kata !== undefined || item.clean !== undefined).map((item) => ({ slot, item })))
  .sort((a, b) => (a.item.kata !== undefined ? 0 : 1) - (b.item.kata !== undefined ? 0 : 1) || (a.item.kata ?? a.item.clean ?? 0) - (b.item.kata ?? b.item.clean ?? 0));

const DEFAULTS: Equipped = { cardBack: "card-back:department-issue", matFrame: "mat-frame:none", boardToken: "board-token:paper-crane", title: "title:none" };

/** The slot and catalog entry for a cosmetic id, or null for an id the catalog does not know. */
export function findCosmetic(id: string): { slot: Slot; item: Cosmetic } | null {
  for (const slot of SLOTS) {
    const item = COSMETICS[slot].find((entry) => entry.id === id);
    if (item) return { slot, item };
  }
  return null;
}

/** A cosmetic or title reward in the level track's words, by its catalog name: "Board token: Push Pin". */
export function cosmeticLabel(id: string) {
  const found = findCosmetic(id);
  return found ? `${SLOT_NAME[found.slot]}: ${found.item.name}` : id;
}

export const cosmeticsRecord = defineRecord<Record<string, unknown>>({ label: "Wardrobe record", key: saveKey("paper-fu-cosmetics-v1"), version: 1, parse: asObject, empty: () => ({}) });
/** The record's list of entitlements whose items were put on once already (see wearNewEntitlements). */
const WORN_GRANTS = "wornGrants";
const listeners = new Set<() => void>();
let cached: Equipped | null = null;

const readRecord = (): Record<string, unknown> => cosmeticsRecord.read();

function wornGrants(): string[] {
  const listed = readRecord()[WORN_GRANTS];
  return Array.isArray(listed) ? listed.filter((name): name is string => typeof name === "string") : [];
}

export function equipped(): Equipped {
  if (cached) return cached;
  const record = readRecord();
  cached = { ...DEFAULTS, ...Object.fromEntries(SLOTS.filter((slot) => typeof record[slot] === "string").map((slot) => [slot, record[slot]])) };
  return cached!;
}

function store(next: Equipped, grants = wornGrants()) {
  cached = next;
  cosmeticsRecord.write(grants.length ? { ...next, [WORN_GRANTS]: grants } : next); // false when storage is blocked
  for (const listener of listeners) listener();
}

/** Equip a cosmetic the player has reached the level for. Returns false if it is still locked. */
export function equip(slot: Slot, id: string, level: number) {
  const item = COSMETICS[slot].find((entry) => entry.id === id);
  if (!item || !isUnlocked(item, level)) return false;
  store({ ...equipped(), [slot]: id });
  applyCosmetics(cached!, level);
  return true;
}

/**
 * Put on the items of an entitlement the moment it first arrives (the Founder's frame and title), once per
 * entitlement: a gift shows on the next load with no trip to the Wardrobe, and taking it off there sticks, because
 * the record remembers which entitlements were already worn. Returns whether anything changed.
 */
export function wearNewEntitlements(held: readonly string[] = entitlements.get()) {
  const already = wornGrants();
  const fresh = held.filter((name) => !already.includes(name));
  if (!fresh.length) return false;
  const next = { ...equipped() };
  for (const slot of SLOTS) {
    const gift = COSMETICS[slot].find((item) => item.entitlement !== undefined && fresh.includes(item.entitlement));
    if (gift) next[slot] = gift.id;
  }
  store(next, [...already, ...fresh]);
  return true;
}
// The entitlements arrive with the sign-in session (app/platform/cloud-runtime.ts), after the page has started.
entitlements.subscribe(() => { wearNewEntitlements(); });

export function useEquipped() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, equipped, () => DEFAULTS);
}

/** What is actually worn: anything above the player's level (a reset career, another device's save) falls back. */
export function worn(choice: Equipped, level: number, tally: KataTally = kataTally()): Equipped {
  const ok = (slot: Slot) => { const item = COSMETICS[slot].find((entry) => entry.id === choice[slot]); return item && isUnlocked(item, level, tally) ? choice[slot] : DEFAULTS[slot]; };
  return Object.fromEntries(SLOTS.map((slot) => [slot, ok(slot)])) as Equipped;
}

/** Sets data-card-back and data-mat-frame on <html> so stylesheets can dress the pack backs and the mat. */
export function applyCosmetics(choice: Equipped, level: number) {
  if (typeof document === "undefined") return;
  const now = worn(choice, level);
  document.documentElement.dataset.cardBack = now.cardBack.split(":")[1];
  document.documentElement.dataset.matFrame = now.matFrame.split(":")[1];
}

export const titleName = (choice: Equipped, level: number) => COSMETICS.title.find((entry) => entry.id === worn(choice, level).title)?.name ?? "Field Agent";
