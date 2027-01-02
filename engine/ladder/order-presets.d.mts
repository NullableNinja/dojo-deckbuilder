// Types for engine/ladder/order-presets.mjs (read by the app's TypeScript; the engine itself is plain JavaScript).
import { type StandingOrders } from "./orders.mjs";
export type OrderPreset = { id: string; label: string; line: string; hpLine: number; hpWords: string; stops: Record<string, boolean> };
export declare const PRESETS: { summary?: string; default: string; list: OrderPreset[] };
/** Every reason the presets data cannot be used (empty when it can). */
export declare function validatePresets(data?: unknown): string[];
export declare function presetById(id: string | undefined): OrderPreset;
export declare function readPresetId(id: unknown): string;
/** These orders with a preset's handoffs: its stops switched as it says, and its id (which carries its HP line). */
export declare function withPreset(orders: StandingOrders, id: string): StandingOrders;
/** Whether the orders' handoffs are still exactly their preset's. */
export declare function presetIntact(orders: StandingOrders): boolean;
/** The share of Max HP the "hp-line" stop hands back below, on these orders. */
export declare function stopLine(orders: StandingOrders | null | undefined): number;
/** How that line reads in words ("half", "40%", "a quarter"). */
export declare function stopLineWords(orders: StandingOrders | null | undefined): string;
