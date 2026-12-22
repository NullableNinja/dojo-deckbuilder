// Where each card of the phone hand sits (app/mat/phone-mat.tsx). The hand is a spotlight by default (owner, Dec 12: the
// fanned cards were "damn near unusable until you expand them"; docs/design/phone-hand/): one card stands upright at
// full size in the hand, so its art and rules read without opening it, and the rest fan small behind it on both sides.
// Swiping along the hand or pressing ← → brings another card upright; a tap picks a card as before. The other layouts
// are the player's to choose in Settings › Play (owner: "maybe those are optional settings ... so that users can
// choose what works for them"): the wide fan, the rail and the classic fan.
import { HAND_PRIORITY } from "./hand-action.ts";

export type HandLayout = "spotlight" | "wide" | "rail" | "fan";
/** `behind`: which side of the upright card a spotlight card sits on (its name strip runs down that outer edge). */
export type HandSlot = { x: number; rotate: number; drop: number; scale?: number; z?: number; behind?: -1 | 1 };

/** Every layout, the default first. */
export const HAND_LAYOUTS: readonly HandLayout[] = ["spotlight", "wide", "rail", "fan"];
/** What each layout is called in Settings, and what it does in a line. */
export const HAND_LAYOUT_WORDS: Record<HandLayout, { label: string; detail: string }> = {
  spotlight: { label: "Spotlight", detail: "One card upright and readable, the rest fanned behind it" },
  wide: { label: "Wide fan", detail: "Bigger cards fanned wide, every card's top and art in view" },
  rail: { label: "Rail", detail: "Whole cards side by side; scroll the row" },
  fan: { label: "Classic fan", detail: "Small cards overlapping on a shallow arc" },
};

/** Card widths: today's fan keeps its 92–100 px; the others are bigger so the art reads. Wider than a phone, 150–160. */
export function handCardWidth(layout: HandLayout, width: number, count: number): number {
  if (layout === "fan") return width >= 560 ? 150 : width < 360 || count >= 8 ? 92 : 100;
  if (width >= 560) return 160;
  if (layout === "spotlight") return width < 380 ? 128 : 140;
  if (layout === "rail") return width < 380 ? 112 : 120;
  return count >= 8 ? 112 : 124;
}

/** What each layout's fan adds below and above a card's 5:7 face (app/mat/phone-mat.css, `.pm-fan` heights). */
const FAN_EXTRA: Record<HandLayout, number> = { spotlight: 20, wide: 44, fan: 30, rail: 38 };
const SMALLEST_FIT = 72;

/** A card no taller than the hand has room for: sideways the hand's height is fixed by the screen, not its cards (W2-01).
 *  `room` is null when the hand grows to fit its cards, which is every upright layout. */
export function fitCardWidth(layout: HandLayout, cardWidth: number, room: number | null): number {
  if (room === null) return cardWidth;
  return Math.max(SMALLEST_FIT, Math.min(cardWidth, Math.floor((room - FAN_EXTRA[layout]) / 1.4)));
}

/** The overlapping fan: more overlap as the hand grows, on a shallow arc. */
export function fanSlots(count: number, width: number, cardWidth: number): HandSlot[] {
  const middle = (count - 1) / 2;
  // The tilt swings a card's corners outwards, so the end cards keep a margin for it.
  // A shallow tilt keeps every card's top-left strip (badge, number, word, zone) at least a badge wide.
  const tilt = Math.min(3, 8.4 / Math.max(1, count - 1));
  const swing = cardWidth * 1.4 * Math.sin(tilt * middle * Math.PI / 180);
  const step = count > 1 ? Math.min(cardWidth * .74, Math.max(12, (width - cardWidth - 2 * swing - 8) / (count - 1))) : 0;
  return Array.from({ length: count }, (_, index) => { const offset = index - middle; return { x: offset * step, rotate: offset * tilt, drop: offset * offset * 1.4 }; });
}

/** The wide fan: every card turns about a pivot well below the hand, so the tops spread apart and their art shows. */
export function wideSlots(count: number, width: number, cardWidth: number): HandSlot[] {
  const middle = (count - 1) / 2;
  const tilt = count > 1 ? Math.min(11, 52 / (count - 1)) : 0;
  const step = count > 1 ? Math.min(cardWidth * .5, Math.max(10, (width - cardWidth - 28) / (count - 1))) : 0;
  return Array.from({ length: count }, (_, index) => { const offset = index - middle; return { x: offset * step, rotate: offset * tilt, drop: offset * offset * 2.4 }; });
}

/** How far the cards behind the upright one shrink. */
export const BEHIND_SCALE = .7;

/**
 * The spotlight: the card at `at` stands upright; the others keep hand order, those before it fanned to its left and
 * those after to its right, each side spread over the room it has. The upright card leans toward the emptier side, so
 * the whole hand sits centred even when the upright card is the first or the last. `uprightWidth` is the room the
 * upright place takes: the card's width, or less while that card stands above the hand and its place is an empty slot,
 * so the cards behind spread wider (mat-clunky PR 1). `leftReserve` keeps the upright card's left edge that far from
 * the fan's, clear of the hand's Hand list button, so its chip is never under it.
 */
export function spotlightSlots(count: number, at: number, width: number, cardWidth: number, { uprightWidth = cardWidth, leftReserve = 0 }: { uprightWidth?: number; leftReserve?: number } = {}): HandSlot[] {
  if (count < 1) return [];
  const before = at, after = count - 1 - at;
  const reach = Math.max(0, width / 2 - uprightWidth / 2 - 6);
  const behind = cardWidth * BEHIND_SCALE;
  const leftmost = Math.max(-reach, Math.min(reach, leftReserve + uprightWidth / 2 - width / 2));
  const clampLean = (lean: number) => Math.max(leftmost, Math.min(reach, lean));
  // An empty slot (uprightWidth < cardWidth, a card standing above the hand) sits where both sides' cards get the same
  // strip each: side room A ± lean shared over its cards, so lean = A (before − after) / (before + after − 2).
  const side = width / 2 - behind / 2 - 4 - uprightWidth / 2;
  const evenLean = before + after > 2 ? side * (before - after) / (before + after - 2) : 0;
  const lean = count < 2 ? 0 : clampLean(uprightWidth < cardWidth ? evenLean : ((before - after) / (count - 1)) * width * .22);
  const stepFor = (side: -1 | 1, many: number) => {
    if (many < 2) return 0;
    const edge = width / 2 - side * lean;
    const room = edge - behind / 2 - 4 - uprightWidth * .5;
    return Math.max(8, Math.min(cardWidth * .42, room / (many - 1)));
  };
  const steps = { [-1]: stepFor(-1, before), [1]: stepFor(1, after) } as Record<number, number>;
  return Array.from({ length: count }, (_, index) => {
    const k = index - at;
    if (k === 0) return { x: lean, rotate: 0, drop: -10, scale: 1, z: count + 2 };
    const side = Math.sign(k) as -1 | 1, depth = Math.abs(k);
    return { x: lean + side * (uprightWidth * .5 + (depth - 1) * steps[side]), rotate: side * (4 + depth * 2), drop: 18 + depth * 4, scale: BEHIND_SCALE, z: count - depth, behind: side };
  });
}

/** What the spotlight needs to know about each card to choose the one that stands up: `action` is the type of the
 *  card's primary action (hand-action.ts), when it has one. */
type UprightCard = { id: string; playable: boolean; junk: boolean; action?: string | null };

/** A playable card's rank for standing up: its action's place in HAND_PRIORITY (an Attack before cashing a Bad Habit). */
const actionRank = (action: string | null | undefined) => {
  const at = action ? HAND_PRIORITY.indexOf(action) : -1;
  return at >= 0 ? at : HAND_PRIORITY.length;
};

/**
 * Which card stands upright: the one picked, else the one Auto is about to play, else the one last brought up, else
 * the playable card whose action ranks first in HAND_PRIORITY (the leftmost on a tie), else the first that is not
 * Junk, else the middle of the hand.
 */
export function uprightIndex(cards: UprightCard[], { picked = null, autoPick = null, peek = null }: { picked?: string | null; autoPick?: string | null; peek?: string | null } = {}): number {
  if (!cards.length) return -1;
  for (const id of [picked, autoPick, peek]) { const at = id ? cards.findIndex((card) => card.id === id) : -1; if (at >= 0) return at; }
  const playable = cards.reduce((best, card, index) => card.playable && (best < 0 || actionRank(card.action) < actionRank(cards[best].action)) ? index : best, -1);
  if (playable >= 0) return playable;
  const notJunk = cards.findIndex((card) => !card.junk);
  return notJunk >= 0 ? notJunk : Math.floor((cards.length - 1) / 2);
}

/** How far a finger may drift on the standing card before a long press becomes a drag, in px. */
const PRESS_SLOP = 8;
/** Whether a press on the standing card has moved far enough, in any direction, to stop counting as a long press. */
export const pressMoved = (dx: number, dy: number) => Math.abs(dx) > PRESS_SLOP || Math.abs(dy) > PRESS_SLOP;
