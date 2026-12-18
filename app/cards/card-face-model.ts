// The facts every card face reads (docs/card-faces-plan.md, section 4.3): the family and its frame, the key number
// with its word, the zone word, Focus, the series line, the one-line effect and what a screen reader hears. The
// Standard, Case File and Two Faces faces all draw from this one model and never re-derive a fact. Everything comes
// from card data (designType, rail roles and labels, zone, focusValue, trigger and limit labels, the effect
// program), never from a card's ID or name. Pure.
import { frameOf, spineWord, type CardFrame } from "./card-frame.ts";
import { summarize, type ProgramStep } from "./card-summary.ts";
import { stateSpeech, type PlayState } from "../mat/why-chip.ts";
import type { Scene } from "../forge/forge-scene.ts";

type RailEntry = { label: string; value: string | number; role?: string };
export type FaceCard = {
  catalogId: string; id?: string; name: string; designType: string; cardType?: string; fpCost?: number | null; focusValue?: number | null;
  /** A Weapon's or Armor's Wear price (the Durability house rule) and, inside a match that charges it, the printed one. */
  fpCostByHouseRule?: Record<string, number> | null; printedFpCost?: number | null;
  zone?: string | null; rail?: RailEntry[]; tags?: string[];
  triggerLabel?: string | null; limitLabel?: string | null; rulesText?: string; flavorText?: string | null;
  art?: { file?: string | null; castIds?: string[]; needsRevision?: boolean; scene?: Scene };
  /** An image to use instead of the catalog art (the Card Forge). */
  artUrl?: string | null;
  /** Overrides the "Second Printing" series line (the Card Forge). */
  series?: string;
  /** The card's own structured effect program, when the caller has it (a forged card); else it is looked up by catalogId. */
  program?: readonly ProgramStep[] | null;
  /** A Gold Star refinement this copy carries (engine/seat-upgrades.mjs refineInstance marks a bought copy the same way). */
  refined?: Refined | null;
};

/** A Gold Star refinement: the printed stat it raises and by how much. */
export type Refined = { stat: string; amount: number };

/** The badge number and the word that says what it is: "3" "POWER", "+1" "ATK BONUS". */
type KeyStat = { value: string; word: string };
export type FaceModel = {
  frame: CardFrame;
  typeWord: string;
  key: KeyStat | null;
  /** HIGH, MID, LOW or ANY: only on cards whose zone rail is labelled "Zone" (Attacks and Defenses). */
  zone: string | null;
  focus: number | null;
  /** "TECHNIQUE · ATTACK" from data, or a forged card's own series. */
  series: string;
  summary: string | null;
  trigger: string | null;
  limit: string | null;
};

const shown = (value: unknown) => value !== null && value !== undefined && value !== "" && value !== "—";

/** The badge number: the value of the first rail entry whose role is "power", for families that carry one. */
export function keyStatOf(card: Pick<FaceCard, "rail">, frame: CardFrame): KeyStat | null {
  if (!frame.numbered) return null;
  const entry = (card.rail ?? []).find((cell) => cell.role === "power");
  return entry && shown(entry.value) ? { value: String(entry.value), word: entry.label.toUpperCase() } : null;
}

/** The zone as a word, for cards whose rail has a "Zone" cell. */
export function zoneWordOf(card: Pick<FaceCard, "rail" | "zone">): string | null {
  const hasZoneCell = (card.rail ?? []).some((cell) => cell.role === "zone" && cell.label === "Zone");
  return hasZoneCell && shown(card.zone) ? String(card.zone).toUpperCase() : null;
}

/** A limit worth printing: "NO LIMIT" (and "NO LIMIT · NO LIMIT") says nothing. */
export const limitOf = (label: string | null | undefined) => label && !/^NO LIMIT( · NO LIMIT)*$/i.test(label) ? label : null;

/**
 * The face of a refined copy: its key number (the first rail cell with role "power", which prints the stat a refinement
 * raises: content/fighter-upgrades.json `cardRefinement.face`) raised by the refinement. Any other card is returned as it is.
 */
export function refinedFace<T extends FaceCard>(card: T): T {
  const refined = card.refined;
  if (!refined) return card;
  let raised = false;
  const rail = (card.rail ?? []).map((cell) => {
    const printed = Number(cell.value);
    if (raised || cell.role !== "power" || !Number.isFinite(printed)) return cell;
    raised = true;
    return { ...cell, value: printed + refined.amount };
  });
  return raised ? { ...card, rail } : card;
}

/** ", improved with a Gold Star: +1 Attack Power" for a refined copy, else "". */
const refinedSpeech = (card: Pick<FaceCard, "refined">) => card.refined ? ` Improved with a Gold Star: +${card.refined.amount} ${card.refined.stat}.` : "";

/** "Technique · Attack"; a type its design repeats is said once ("Location", not "Location · Location"). */
export function seriesLine(cardType: string | undefined, designType: string): string {
  const type = cardType ?? "Dojo Deckbuilder";
  return type.toLowerCase() === designType.toLowerCase() ? type : `${type} · ${designType}`;
}

export function faceModel(card: FaceCard, program?: readonly ProgramStep[] | null): FaceModel {
  const frame = frameOf(card.designType);
  return {
    frame,
    typeWord: spineWord(card.designType),
    key: keyStatOf(card, frame),
    zone: zoneWordOf(card),
    focus: typeof card.focusValue === "number" ? card.focusValue : null,
    series: (card.series ?? seriesLine(card.cardType, card.designType)).toUpperCase(),
    summary: summarize(card.program ?? program, frame.family),
    trigger: card.triggerLabel || null,
    limit: limitOf(card.limitLabel),
  };
}

const sentenceCase = (word: string) => `${word.slice(0, 1)}${word.slice(1).toLowerCase()}`;

/**
 * The accessible name of a card, built in one place so the hand, the Market and the inspector say the same thing:
 * "Lanyard Hook Kick. Attack, 3 Power, Low. Hit: give 1 Paper Cut. Focus +1. Playable now."
 */
export function faceSpeech(card: Pick<FaceCard, "name" | "designType" | "refined">, model: FaceModel, state?: PlayState): string {
  const facts = [card.designType, model.key && `${model.key.value} ${sentenceCase(model.key.word)}`, model.zone && sentenceCase(model.zone)].filter(Boolean).join(", ");
  return [
    `${card.name}.`,
    `${facts}.`,
    model.summary ? `${model.summary}.` : "",
    model.focus !== null ? `Focus +${model.focus}.` : "",
    refinedSpeech(card).trim(),
    stateSpeech(state),
  ].filter(Boolean).join(" ");
}
