// Standing Orders and auto-continue on the Corporate Ladder, app side: a thin adapter over engine/ladder/orders.mjs
// (types in engine/ladder/orders.d.mts), where `decide`, `applyStep` and the words live. This file adds only the saved
// preference, which needs the save manifest.
import { saveKey } from "../platform/save-manifest.ts";
import { applyStep, decide, defaultOrders, readOrders, type OrderContext, type StandingOrders, type StopReason } from "../../engine/ladder/orders.mjs";
import { softFailure } from "../platform/soft-failure.ts";
import { placeWords, stopsFor, type FieldRun } from "./ladder-run.ts";

export * from "../../engine/ladder/orders.mjs";
export * from "../../engine/ladder/order-presets.mjs";

/** The first known handoff or the bout whose result determines what can happen next. */
export function nextOrderCheckpoint(run: FieldRun, orders: StandingOrders, context: OrderContext): { where: string; reason: StopReason | null } | null {
  let cursor = run;
  const limit = stopsFor(run).length + 1; // One additional step for the run's offer reroll.
  for (let index = 0; index < limit; index += 1) {
    const step = decide(cursor, orders, context);
    if (step.kind === "stop" || step.kind === "fight") return { where: placeWords(cursor), reason: step.kind === "stop" ? step.reason : null };
    const next = applyStep(cursor, step);
    if (next === cursor) break;
    cursor = next;
  }
  return null;
}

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
