// Standing Orders and auto-continue on the Corporate Ladder, app side: a thin adapter over engine/ladder/orders.mjs
// (types in engine/ladder/orders.d.mts), where `decide`, `applyStep` and the words live. This file adds only the saved
// preference, which needs the save manifest.
import { saveKey } from "../platform/save-manifest.ts";
import { defaultOrders, readOrders, type StandingOrders } from "../../engine/ladder/orders.mjs";
import { softFailure } from "../platform/soft-failure.ts";

export * from "../../engine/ladder/orders.mjs";

// ---------- Saved preferences ----------

/** The record that keeps the player's Standing Orders and view between runs (app/platform/save-manifest.ts). */
export const ORDERS_KEY = saveKey("paper-fu-ladder-orders-v1");
export type OrdersView = "watch" | "brief";
type Store = Pick<Storage, "getItem" | "setItem">;

export function readOrdersPreference(storage: Store | null): { orders: StandingOrders; view: OrdersView } {
  try {
    const saved = JSON.parse(storage?.getItem(ORDERS_KEY) ?? "null");
    return { orders: readOrders(saved?.orders), view: saved?.view === "brief" ? "brief" : "watch" };
  } catch (error) { softFailure("ladder orders unreadable", error); /* storage blocked or the record unreadable: use the fallback */ return { orders: defaultOrders(), view: "watch" }; }
}

export function writeOrdersPreference(storage: Store | null, value: { orders: StandingOrders; view: OrdersView }) {
  try { storage?.setItem(ORDERS_KEY, JSON.stringify(value)); } catch { /* storage blocked: the orders last this visit */ }
}
