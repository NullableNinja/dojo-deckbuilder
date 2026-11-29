// Cosmetics: card backs, mat frames and titles earned on the Clearance Level track (content/cosmetics.json),
// what is equipped on this device, and the attributes that let CSS dress the site. Presentation only.
import { useSyncExternalStore } from "react";
import catalog from "../content/cosmetics.json" with { type: "json" };

export type Cosmetic = { id: string; name: string; level: number; blurb?: string };
export type Slot = "cardBack" | "matFrame" | "title";
export type Equipped = Record<Slot, string>;
export const COSMETICS = { cardBack: catalog.cardBacks as Cosmetic[], matFrame: catalog.matFrames as Cosmetic[], title: catalog.titles as Cosmetic[] };
export const DIPLOMAS = catalog.diplomas as { belt: string; level: number; color: string }[];
const DEFAULTS: Equipped = { cardBack: "card-back:department-issue", matFrame: "mat-frame:none", title: "title:none" };

const KEY = "paper-fu-cosmetics-v1";
const listeners = new Set<() => void>();
let cached: Equipped | null = null;

export function equipped(): Equipped {
  if (cached) return cached;
  try { cached = { ...DEFAULTS, ...JSON.parse(window.localStorage.getItem(KEY) ?? "{}") }; } catch { cached = { ...DEFAULTS }; }
  return cached!;
}

/** Equip a cosmetic the player has reached the level for. Returns false if it is still locked. */
export function equip(slot: Slot, id: string, level: number) {
  const item = COSMETICS[slot].find((entry) => entry.id === id);
  if (!item || item.level > level) return false;
  cached = { ...equipped(), [slot]: id };
  try { window.localStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* storage blocked */ }
  applyCosmetics(cached, level);
  for (const listener of listeners) listener();
  return true;
}

export function useEquipped() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, equipped, () => DEFAULTS);
}

/** What is actually worn: anything above the player's level (a reset career, another device's save) falls back. */
export function worn(choice: Equipped, level: number): Equipped {
  const ok = (slot: Slot) => (COSMETICS[slot].find((entry) => entry.id === choice[slot])?.level ?? Infinity) <= level ? choice[slot] : DEFAULTS[slot];
  return { cardBack: ok("cardBack"), matFrame: ok("matFrame"), title: ok("title") };
}

/** Sets data-card-back and data-mat-frame on <html> so stylesheets can dress the pack backs and the mat. */
export function applyCosmetics(choice: Equipped, level: number) {
  if (typeof document === "undefined") return;
  const now = worn(choice, level);
  document.documentElement.dataset.cardBack = now.cardBack.split(":")[1];
  document.documentElement.dataset.matFrame = now.matFrame.split(":")[1];
}

export const titleName = (choice: Equipped, level: number) => COSMETICS.title.find((entry) => entry.id === worn(choice, level).title)?.name ?? "Field Agent";
