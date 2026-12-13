// How the Card Forge explains a price (app/forge/card-forge-page.tsx): the cost part by part (the requisition slip), what
// each effect adds and does before you choose it, and the printed cards a design is "priced like". Every number comes
// from the engine's one cost formula (engine/custom-cards.mjs), so the slip always adds up to the card's cost.
import secondPrintingPack from "../../content/editions/second-printing/runtime.json" with { type: "json" };
import statusJson from "../../content/experimental/status-effects.json" with { type: "json" };
import { customCardCostParts, customEffectCost, nearestPrintedCards } from "../../engine/custom-cards.mjs";
import { FORGE_MENU, specOf, type ForgeDesign, type ForgeKind, type MenuEffect } from "./card-forge.ts";

export type CostPart = { label: string; value: number };
type PricedLike = { catalogId: string; name: string; fpCost: number; power: number | null; shared: number };

/** The design's Focus cost, part by part; the parts sum to the cost on the card. */
export const costPartsOf = (design: ForgeDesign) => customCardCostParts(FORGE_MENU, specOf(design)) as CostPart[];

/** What an effect adds to the cost at this amount, before rounding. */
export const effectCost = (kind: ForgeKind, effect: MenuEffect, amount: number) => customEffectCost(FORGE_MENU, kind, { id: effect.id, amount }) as number;

/** A Focus amount as the slip prints it: whole numbers plain, halves with one decimal, and a sign when asked. */
export function formatFocus(value: number, signed = false) {
  const text = Number.isInteger(value) ? String(Math.abs(value)) : Math.abs(value).toFixed(1);
  if (value < 0) return `−${text}`;
  return signed ? `+${text}` : text;
}

const STATUS_SUMMARY = new Map((statusJson as { effects: { id: string; summary?: string }[] }).effects.map((status) => [status.id, status.summary ?? ""]));
const SHORT_SENTENCE = 30;
/** The opening of a summary: its first sentence, with the next one too when the first is only a word or two ("Bleed."). */
function opening(text: string) {
  const sentences = text.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [text];
  return sentences[0].length < SHORT_SENTENCE && sentences[1] ? `${sentences[0]}${sentences[1]}`.trim() : sentences[0].trim();
}

/** What an effect does, in one line: its own `help`, or the opening of its status's summary. */
export function effectHelp(effect: MenuEffect): string {
  if (effect.help) return effect.help;
  return opening(effect.status ? STATUS_SUMMARY.get(effect.status) ?? "" : "");
}

/** The printed cards matches deal (the Second Printing's) and their effect programs. */
const PRINTED = { forge: FORGE_MENU, cards: (secondPrintingPack as { cards: unknown[] }).cards, programs: (secondPrintingPack as { programs: Record<string, unknown> }).programs };
/** The printed cards this design is priced like: same kind, nearest cost, then power, then shared program operations. */
export const pricedLike = (design: ForgeDesign, count = 2) => nearestPrintedCards(PRINTED, specOf(design), count) as PricedLike[];
