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
/** A card face is 5:7. */
const CARD_ASPECT = 1.4;

/** The idle spotlight upright: the steps between its cards behind never close below this, so each keeps at least 24px
 *  uncovered after its scale and tilt (axe's target-size minimum; 23px measured 21.3), and its cards are never narrower
 *  than NARROWEST_UPRIGHT (the narrowest a seven-card hand needs at 360). */
const MIN_UPRIGHT_STEP = 26;
const NARROWEST_UPRIGHT = 100;

/**
 * A card that fits the hand, sized while nothing stands (`idle`: the fan's width, the hand size and, upright, the room
 * kept for Hand list). Sideways (`room`, W2-01) the hand's height is fixed by the screen: its cards fit that height,
 * and in the spotlight the narrow column's width too. Upright (`room` null) the hand grows to fit its cards, and in the
 * spotlight they shrink only as far as every upright position needs to keep its steps and its corners on screen. One
 * rule both ways (docs/decisions/landscape-idle-hand.md, LIH-11); a card standing keeps the width it has today.
 */
export function fitCardWidth(layout: HandLayout, cardWidth: number, room: number | null, idle?: { width: number; count: number; leftReserve?: number }): number {
  const spotlight = layout === "spotlight" && idle;
  if (room === null) return spotlight ? widestFit(cardWidth, NARROWEST_UPRIGHT, (width) => uprightSpotlightFits(idle.count, idle.width, width, idle.leftReserve ?? 0)) : cardWidth;
  const tall = Math.max(SMALLEST_FIT, Math.min(cardWidth, Math.floor((room - FAN_EXTRA[layout]) / CARD_ASPECT)));
  return spotlight ? widestFit(tall, SMALLEST_FIT, (width) => sidewaysSpotlightFits(idle.count, idle.width, width)) : tall;
}

/** The widest whole width from `widest` down to `narrowest` that `fits`; `narrowest` when none does. */
function widestFit(widest: number, narrowest: number, fits: (width: number) => boolean): number {
  for (let width = widest; width > narrowest; width -= 1) if (fits(width)) return width;
  return Math.min(widest, narrowest);
}

/**
 * Whether an upright idle spotlight of `count` cards this wide fits a fan this wide wherever its upright card stands:
 * every step between two cards behind at least MIN_UPRIGHT_STEP, and every card's top corner, tilted, on the screen.
 */
export function uprightSpotlightFits(count: number, width: number, cardWidth: number, leftReserve: number): boolean {
  const behind = cardWidth * BEHIND_SCALE;
  for (let at = 0; at < count; at += 1) {
    const slots = spotlightSlots(count, at, width, cardWidth, { leftReserve });
    for (let index = 0; index < count; index += 1) {
      if (index === at) continue;
      const side = Math.sign(index - at), inner = index - side, turn = Math.abs(slots[index].rotate) * Math.PI / 180;
      const corner = side * slots[index].x + behind / 2 * Math.cos(turn) + behind * CARD_ASPECT * Math.sin(turn);
      if (corner > width / 2 + FAN_INSET + 0.01) return false;
      if (inner !== at && Math.abs(slots[index].x - slots[inner].x) < MIN_UPRIGHT_STEP) return false;
    }
  }
  return true;
}

/** The area a finger needs on each card (a 44px square). */
const MIN_TAP_AREA = 44 * 44;
/** Width a strip keeps to spare: the mat's checks count tap areas on a 2px grid, and a touch near an edge can miss. */
const SPARE = 2;

/**
 * Whether a sideways spotlight of `count` cards this wide fits a fan this wide wherever its upright card stands (the
 * width never changes while the player browses). Every card stays inside the fan, and every card behind keeps
 * uncovered at least MIN_TAP_AREA (its strip down the card, and the band along its foot that sits a step below the card
 * in front) and a point a quarter of the way in from its outer edge, which is what a tour lights a card by
 * (app/learn/tour/spotlight-overlay.tsx).
 */
export function sidewaysSpotlightFits(count: number, width: number, cardWidth: number): boolean {
  const behind = cardWidth * BEHIND_SCALE, tall = behind * CARD_ASPECT;
  for (let at = 0; at < count; at += 1) {
    const slots = spotlightSlots(count, at, width, cardWidth, { sideways: true });
    for (let index = 0; index < count; index += 1) {
      if (index === at) continue;
      const side = Math.sign(index - at), inner = index - side;
      const outerEdge = (one: number) => side * slots[one].x + (one === at ? cardWidth : behind) / 2;
      const strip = outerEdge(index) - outerEdge(inner);
      // The band under the next card in runs from the upright card's edge (it covers the rest) to that card's edge.
      const band = inner === at ? 0 : (slots[index].drop - slots[inner].drop) * (outerEdge(inner) - Math.max(outerEdge(index) - behind, outerEdge(at)));
      if (outerEdge(index) > width / 2 || strip < behind / 4 + SPARE || (strip - SPARE) * tall + band < MIN_TAP_AREA) return false;
    }
  }
  return true;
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
/** How far the upright card sits up from the fan's foot (a negative drop), and how much lower each card behind sits
 *  than the next one in when the phone is sideways. */
const UPRIGHT_DROP = -10;
const SIDEWAYS_STEP = 10;
/** The fan stops this far short of the screen's edges (app/mat/phone-mat.css, `.pm-fan`). */
const FAN_INSET = 4;

/**
 * The spotlight: the card at `at` stands upright; the others keep hand order, those before it fanned to its left and
 * those after to its right, each side spread over the room it has. The upright card leans toward the emptier side, so
 * the whole hand sits centred even when the upright card is the first or the last. `uprightWidth` is the room the
 * upright place takes: the card's width, or less while that card stands above the hand and its place is an empty slot,
 * so the cards behind spread wider (mat-clunky PR 1). `leftReserve` keeps the upright card's left edge that far from
 * the fan's, clear of the hand's Hand list button, so its chip is never under it. Idle, the outermost card's tilt counts
 * too, so its far corner stays on the screen (it used to leave it on upright phones).
 *
 * `sideways` (a phone held sideways, nothing standing): the hand is a narrow column beside the action column, so the
 * upright card sits where both sides get the same strip each, as the empty slot does, and the cards behind stand
 * untilted, each one further out a step lower, the outermost on the upright card's foot: nothing drops off the screen,
 * and each card shows a band along its foot as well as its strip (docs/decisions/landscape-idle-hand.md).
 */
export function spotlightSlots(count: number, at: number, width: number, cardWidth: number, { uprightWidth = cardWidth, leftReserve = 0, sideways = false }: { uprightWidth?: number; leftReserve?: number; sideways?: boolean } = {}): HandSlot[] {
  if (count < 1) return [];
  const before = at, after = count - 1 - at;
  const reach = Math.max(0, width / 2 - uprightWidth / 2 - 6);
  const behind = cardWidth * BEHIND_SCALE;
  const leftmost = Math.max(-reach, Math.min(reach, leftReserve + uprightWidth / 2 - width / 2));
  const clampLean = (lean: number) => Math.max(leftmost, Math.min(reach, lean));
  const idle = uprightWidth >= cardWidth;
  const tilt = (depth: number) => sideways ? 0 : 4 + depth * 2;
  // An empty slot (uprightWidth < cardWidth, a card standing above the hand) sits where both sides' cards get the same
  // strip each: side room A ± lean shared over its cards, so lean = A (before − after) / (before + after − 2).
  const side = width / 2 - behind / 2 - 4 - uprightWidth / 2;
  const evenLean = before + after > 2 ? side * (before - after) / (before + after - 2) : 0;
  const lean = count < 2 ? 0 : clampLean(!idle || sideways ? evenLean : ((before - after) / (count - 1)) * width * .22);
  const stepFor = (side: -1 | 1, many: number) => {
    if (many < 2) return 0;
    const edge = width / 2 - side * lean;
    const room = edge - behind / 2 - 4 - uprightWidth * .5;
    // The outermost card turns about its foot, so its top corner swings out past its half width: it may reach the
    // screen's edge, FAN_INSET beyond the fan's, and no further.
    const turn = tilt(many) * Math.PI / 180;
    const swung = idle ? Math.min(room, edge + FAN_INSET - behind / 2 * Math.cos(turn) - behind * CARD_ASPECT * Math.sin(turn) - uprightWidth * .5) : room;
    return Math.max(8, Math.min(cardWidth * .42, swung / (many - 1)));
  };
  const steps = { [-1]: stepFor(-1, before), [1]: stepFor(1, after) } as Record<number, number>;
  const deepest = Math.max(before, after);
  return Array.from({ length: count }, (_, index) => {
    const k = index - at;
    if (k === 0) return { x: lean, rotate: 0, drop: UPRIGHT_DROP, scale: 1, z: count + 2 };
    const side = Math.sign(k) as -1 | 1, depth = Math.abs(k);
    const drop = sideways ? UPRIGHT_DROP - SIDEWAYS_STEP * (deepest - depth) : 18 + depth * 4;
    return { x: lean + side * (uprightWidth * .5 + (depth - 1) * steps[side]), rotate: side * tilt(depth), drop, scale: BEHIND_SCALE, z: count - depth, behind: side };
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
