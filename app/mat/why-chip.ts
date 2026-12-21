// Why a card can't be played right now (docs/card-faces-plan.md, section 2.9 and step 6). An unplayable card keeps its
// art and type colour; it drops a little in the fan and wears a why-chip: an ink tab of at most two words of at most
// eight letters, from a fixed vocabulary. The lifted card says the same thing as a sentence, and the screen reader
// hears it. The reasons come from the engine's read-only query (engine/why-not.mjs); the words live in
// content/why-chips.json. Pure.
import words from "../../content/why-chips.json" with { type: "json" };
import { whyNotPlayableHand } from "../../engine/why-not.mjs";

/** A turn window a card is used in (engine/why-not.mjs `timing`). */
type WhyWindow = "Initiate" | "Yell" | "Ascend" | "Defense";

export type WhyReason =
  | { kind: "zone"; incoming: string }
  | { kind: "timing"; window: WhyWindow }
  | { kind: "their-turn" | "waiting" | "answer-first" | "react-first" | "no-target" | "restricted" | "cost" | "condition" | "used" | "focus" | "not-now" };
type WhyKind = WhyReason["kind"];

/** A card's state in a match: playable, or not and why. Outside a match a face has no state. */
export type PlayState = { playable: true } | { playable: false; why: WhyReason };

/** Whether two play states say the same thing (they are rebuilt on every render, so identity says nothing). */
export function samePlayState(a: PlayState | undefined, b: PlayState | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.playable || b.playable) return a.playable === b.playable;
  const [x, y] = [a.why, b.why] as Record<string, unknown>[];
  return x.kind === y.kind && x.incoming === y.incoming && x.window === y.window;
}

export const NOT_NOW: WhyReason = { kind: "not-now" };

type Words = { chip: string; sentence: string };
const REASONS = words.reasons as Record<Exclude<WhyKind, "timing">, Words>;
const TIMING = words.timing as Record<WhyWindow, Words>;
const wordsFor = (reason: WhyReason): Words => (reason.kind === "timing" ? TIMING[reason.window] : REASONS[reason.kind]) ?? REASONS["not-now"];
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** The chip's words. Each is at most two words of at most eight characters (tests/collection/card-faces.test.mjs). */
export function whyChip(reason: WhyReason): string {
  return fill(wordsFor(reason).chip, { incoming: reason.kind === "zone" ? reason.incoming : "" }).toUpperCase();
}

/** The lifted card's full sentence. `card` gives the zone and type in the card's own words (data, never an ID). */
export function whySentence(reason: WhyReason, card: { designType?: string; zone?: string | null }): string {
  if (reason.kind !== "zone") return wordsFor(reason).sentence;
  const covers = card.zone && card.zone !== "—" ? fill(words.coversClause, { type: card.designType || "card", zone: card.zone }) : "";
  return fill(wordsFor(reason).sentence, { incoming: reason.incoming, covers });
}

/** What a screen reader hears at the end of a card's name: "Playable now." or "Not playable now: their turn." */
export function stateSpeech(state: PlayState | undefined): string {
  if (!state) return "";
  if (state.playable) return "Playable now.";
  return state.why.kind === "not-now" ? "Not playable now." : `Not playable now: ${whyChip(state.why).toLowerCase()}.`;
}

/** Why a hand card can't be played: one lookup per card, from a single engine query for the whole hand. */
export type HandWhy = (instanceId: string | undefined) => WhyReason;

/**
 * Why each card in this seat's hand can't be played, from the engine's read-only query (engine/why-not.mjs). A card
 * the engine calls playable, or does not know, says NOT NOW: the chip shows only on a card the mat could not play.
 */
export function handReasons(game: unknown, seat: number): HandWhy {
  const reasons = whyNotPlayableHand(game, seat) as Map<string, WhyReason | null>;
  return (instanceId) => (instanceId ? reasons.get(instanceId) : null) ?? NOT_NOW;
}

/** Why a Market card can't be bought: its price is more than the Focus to spend, else NOT NOW. */
export function marketWhy(price: number, focus: number): WhyReason {
  return price > focus ? { kind: "focus" } : NOT_NOW;
}
