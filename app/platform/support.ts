// Supporting the game (the owner, Dec 12: "Buy me a coffee ... somewhere where it's easily stumbled across, cause that
// would be nice since this is all free to play"). Framework-free, so Node tests it.
//
//   - The page is content/support.json. Only https://buymeacoffee.com/<handle> (or www.) is used; while it is empty or
//     anything else, every support link is hidden.
//   - Plain links only: no widget, no third-party script, no tracking, no change to the page's security policy. A link
//     opens in a new tab with rel="noopener noreferrer", so the coffee page never learns where the player came from.
//   - The "Coffee break?" slip on Home is gentle: never in a player's first visit, only after a few finished matches,
//     at most once every 14 days, and one tap puts it away.
import support from "../../content/support.json" with { type: "json" };

const HANDLE = /^[A-Za-z0-9_-]{1,64}$/;

/** The Buy Me a Coffee page, normalised, or null for anything that is not one. */
export function coffeeUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim() || value.length > 200) return null;
  let url: URL;
  try { url = new URL(value.trim()); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash) return null;
  if (url.hostname !== "buymeacoffee.com" && url.hostname !== "www.buymeacoffee.com") return null;
  const handle = url.pathname.replace(/^\/|\/$/g, "");
  return HANDLE.test(handle) ? `https://buymeacoffee.com/${handle}` : null;
}

/** This build's support page, or null (every support link hidden). */
export const SUPPORT_URL = coffeeUrl((support as { buyMeACoffeeUrl?: unknown }).buyMeACoffeeUrl);

export const SUPPORT_WORDS = { line: "Dojo Deckbuilder is free. Buy the dojo a coffee", cup: "☕", slipTitle: "Coffee break?", slipBody: "Dojo Deckbuilder is free to play and always will be. If it made your day, you can buy the dojo a coffee.", link: "Buy the dojo a coffee" } as const;

/** The slip's memory (save record paper-fu-coffee-v1): when this profile was first seen and when the slip last showed. */
export type CoffeeRecord = { firstSeen: number; lastShown: number | null };
export const COFFEE_RECORD = "paper-fu-coffee-v1";
export const COFFEE_GAP_DAYS = 14;
export const COFFEE_AFTER_MATCHES = 3;
const DAY = 86_400_000;

export function parseCoffeeRecord(text: string | null): CoffeeRecord | null {
  try {
    const value = JSON.parse(text ?? "null") as Partial<CoffeeRecord> | null;
    if (!value || typeof value.firstSeen !== "number") return null;
    return { firstSeen: value.firstSeen, lastShown: typeof value.lastShown === "number" ? value.lastShown : null };
  } catch { return null; }
}

/**
 * Whether Home may show the slip now: a support page is set; this is not the visit the profile was first seen in;
 * a few matches are finished; and it has not shown in the last 14 days.
 */
export function coffeeSlipDue(facts: { url: string | null; record: CoffeeRecord | null; visitStart: number; finishedMatches: number; now: number }) {
  const { url, record, visitStart, finishedMatches, now } = facts;
  if (!url || !record) return false;
  if (record.firstSeen >= visitStart) return false;
  if (finishedMatches < COFFEE_AFTER_MATCHES) return false;
  return record.lastShown === null || now - record.lastShown >= COFFEE_GAP_DAYS * DAY;
}
