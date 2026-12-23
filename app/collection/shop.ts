// The Supply Cabinet bound to content/shop.json and the career economy (engine/economy/shop.mjs), and the one way pages buy.
import shopJson from "../../content/shop.json" with { type: "json" };
import { createShop } from "../../engine/economy/shop.mjs";
import { careerStore, economy, type CareerState } from "../career/career.ts";
import { formatAmount } from "../ui/amount.ts";

export type ShopItem = { id: string; kind: string; count: number; price: number; label: string; summary: string };
type ShopBalance = { earned: number; spent: number; left: number; owed: number };
type BuyBlocker = "unknown-item" | "open-dojo" | "owed" | "short" | "nothing-to-open" | "duplicate-receipt" | "no-career";
type Shop = {
  currency: { id: string; name: string; perMerit: number };
  items: ShopItem[];
  balance(state: CareerState): ShopBalance;
  oddsLine(item: ShopItem): string | null;
  buyBlocker(state: CareerState, itemId: string): BuyBlocker | null;
  buy(state: CareerState, itemId: string, receipt: { id: string; at: string | null }): { state: CareerState; error: BuyBlocker | null };
};

export const shop = createShop(shopJson, economy) as unknown as Shop;
export const CURRENCY = shop.currency.name;

/** Buy one item for the career on this device. The receipt is saved before the page shows anything. */
export const buyItem = (itemId: string) => careerStore.buy(itemId, shop) as { error: BuyBlocker | null };

/** "1,140 Petty Cash". */
export const cashLabel = (amount: number) => `${formatAmount(amount)} ${CURRENCY}`;

/** Why an item cannot be bought, in the cabinet's words. */
export const BLOCKER_TEXT: Record<BuyBlocker, string> = {
  "unknown-item": "That item is not in the cabinet.",
  "open-dojo": "Open Dojo is on: nothing is bought or earned until you switch back.",
  owed: `Two devices spent the same ${CURRENCY}. The next matches pay it back; nothing you bought is taken away.`,
  short: `Not enough ${CURRENCY} yet. Every Merit a match pays adds ${CURRENCY}.`,
  "nothing-to-open": "Every series you have open is complete, so a pack would have nothing new in it.",
  "duplicate-receipt": "That receipt was already filed.",
  "no-career": "This browser is not keeping your Dojo Record.",
};
