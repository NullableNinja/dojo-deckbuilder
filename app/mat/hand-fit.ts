// How wide the phone hand's cards are (app/mat/phone-hand-fan.tsx): fitted to the hand's height sideways, and in the
// spotlight to the fan's width both ways, so every card behind keeps a strip a finger can land on and every corner
// stays on screen (docs/decisions/landscape-idle-hand.md). Its own module so the shell, which draws the hand layouts'
// small previews (hand-layout-setting.tsx), does not carry it.
import { BEHIND_SCALE, CARD_ASPECT, FAN_INSET, spotlightSlots, type HandLayout } from "./hand-layouts.ts";

/** What each layout's fan adds below and above a card's 5:7 face (app/mat/phone-mat.css, `.pm-fan` heights). */
const FAN_EXTRA: Record<HandLayout, number> = { spotlight: 20, wide: 44, fan: 30, rail: 38 };
const SMALLEST_FIT = 72;

/** The idle spotlight upright: the steps between its cards behind never close below this, so each keeps at least 24px
 *  uncovered after its scale and tilt (axe's target-size minimum; 23px measured 21.3). */
const MIN_UPRIGHT_STEP = 26;
/** The narrowest upright face on which every card name a hand can be dealt reads whole (445 names: 27 are cut at 100px,
 *  one still at 108–112px, none at 114px). */
const NARROWEST_UPRIGHT = 114;
/** How much narrower than its widest fit a crowded upright hand is (a 2px margin on its steps and corners). */
const UPRIGHT_SPARE = 2;

/** The hand's card width, and whether it had to keep today's layout: `loose` when an upright spotlight finds no width
 *  from today's down to NARROWEST_UPRIGHT that keeps its steps and corners (LIH-B1: the rail's case). */
export type HandFit = { cardWidth: number; loose: boolean };

/**
 * A card that fits the hand (`fan`: the fan's width, the hand size and, upright, the room kept for Hand list). Sideways
 * (`room`, W2-01) the hand's height is fixed by the screen: its cards fit that height, and in the spotlight with nothing
 * `standing` the narrow column's width too; a card standing takes room above the fan, so the cards fit the height alone.
 * Upright (`room` null) the hand grows to fit its cards, and in the spotlight they shrink only as far as every upright
 * position needs to keep its steps and its corners on screen. One rule both ways (docs/decisions/landscape-idle-hand.md,
 * LIH-11). Upright the fit ignores `standing`: the fan's height follows its cards, so a width that changed on a tap
 * would resize the fan and lay the mat out again in the tap's frame (LIH-13).
 */
export function fitHand(layout: HandLayout, cardWidth: number, room: number | null, fan?: { width: number; count: number; leftReserve?: number }, standing = false): HandFit {
  if (room === null) {
    if (layout !== "spotlight" || !fan) return { cardWidth, loose: false };
    const fits = (width: number) => uprightSpotlightFits(fan.count, fan.width, width, fan.leftReserve ?? 0);
    const fitted = widestFit(cardWidth, NARROWEST_UPRIGHT, fits);
    if (fitted === null) return { cardWidth, loose: true };
    // A crowded hand takes UPRIGHT_SPARE px less than the widest fit, so its steps and corners are not on the line.
    const spared = fitted < cardWidth ? Math.max(NARROWEST_UPRIGHT, fitted - UPRIGHT_SPARE) : fitted;
    return { cardWidth: fits(spared) ? spared : fitted, loose: false };
  }
  const spotlight = layout === "spotlight" && fan && !standing;
  const tall = Math.max(SMALLEST_FIT, Math.min(cardWidth, Math.floor((room - FAN_EXTRA[layout]) / CARD_ASPECT)));
  return { cardWidth: spotlight ? widestFit(tall, SMALLEST_FIT + 1, (width) => sidewaysSpotlightFits(fan.count, fan.width, width)) ?? SMALLEST_FIT : tall, loose: false };
}

/** The card width alone (fitHand). */
export const fitCardWidth = (...args: Parameters<typeof fitHand>): number => fitHand(...args).cardWidth;

/** The widest whole width from `widest` down to `narrowest` that `fits`, or null when none does. */
function widestFit(widest: number, narrowest: number, fits: (width: number) => boolean): number | null {
  for (let width = widest; width >= narrowest; width -= 1) if (fits(width)) return width;
  return null;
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
