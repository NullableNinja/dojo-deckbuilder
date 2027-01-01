// Where focus goes when the control that had it leaves the mat (A11Y-D36): a decision sheet answered, a card played, a
// dock button swapped for the next step. The browser drops focus to <body>, where a screen reader says nothing and the
// next Tab starts at the top of the page. A sheet hands focus back to the control it opened over. After a play, while
// it is still the player's turn (whenever the game waits on them, an answer to a strike included), the next card in the
// hand takes it: the played card's place, or the one before when the last card went, so a keyboard player keeps their
// place and plays on. The hand's place is remembered only on the way to a play (another hand card, the Play button, a
// sheet the play opens): focus anywhere else forgets it, so a later discard cannot land on a card. The play's result is
// still announced by the mat's live region. An empty hand, a passed turn or any other step hands focus to the turn
// heading. A control that goes from a sheet still open (a card bought in the Upgrade desk) leaves focus in that sheet:
// on the peer now in its slot (the Market card that replaced it, or the one before; when that card is out of reach, its
// own Inspect lens, so the player stays put), else the sheet's Close control, else its first enabled button. A focus
// the player still has, or one they moved off the mat themselves (a tap on blank paper), is never moved.

import { useEffect, useRef, type RefObject } from "react";
import { focusDropped } from "../ui/focus-landing.ts";

type Returnable = { isConnected?: boolean; getClientRects?: () => ArrayLike<unknown> };

/** The mat's own sheets: not native dialogs, so the browser hands nothing back when they close. */
const SHEET = '[role="dialog"][aria-modal="true"]';
/** The player's hand cards, on the phone mat and the desk mat. */
const HAND_CARD = "[data-hand-card]";
/** The dock's Play button: a keyboard play goes hand card, Enter, Play, Enter. */
const PLAY = '[data-tour="dock-use"]';

const onPage = (element: Returnable | null): boolean => Boolean(element?.isConnected && element.getClientRects?.().length);

type ReturnScene<T> = { openSheet: T | null; opener: T | null; hand: readonly T[]; played: number | null; yourTurn: boolean; heading: T | null; active: unknown; body: unknown };

/**
 * The element to give focus to once its control has gone, or null to leave focus where it is. `played` is the place
 * in the hand of a card that has left it since a hand card last had focus, or null when no card left. `openSheet` is
 * the sheet the control went from, while that sheet is still open (a card bought in the Upgrade desk): focus stays in it.
 */
export function focusReturnTarget<T extends Returnable>({ openSheet, opener, hand, played, yourTurn, heading, active, body }: ReturnScene<T>): T | null {
  if (!focusDropped(active as Element | null, body as Element | null)) return null;
  if (onPage(openSheet)) return openSheet;
  if (opener !== body && onPage(opener)) return opener;
  const shown = hand.filter(onPage);
  if (played !== null && yourTurn && shown.length) return shown[Math.min(played, shown.length - 1)];
  return heading;
}

type Placed = { matches?: (selector: string) => boolean; closest?: (selector: string) => unknown };

/** Whether focus on `target` keeps the hand's remembered place: another hand card, the Play button, or a sheet the play opened. */
export function keepsHandPlace(target: Placed): boolean {
  return Boolean(target.matches?.(`${HAND_CARD}, ${PLAY}`) || target.closest?.(SHEET));
}

/** Whether focus left `target` because the player moved it off the mat (a tap on blank paper), not because it was removed. */
export function movedOffByPlayer({ target, related, active, body }: { target: Returnable; related: unknown; active: unknown; body: unknown }): boolean {
  return related === null && Boolean(target.isConnected) && focusDropped(active as Element | null, body as Element | null);
}

// The Upgrade desk's Market draws its cards with the hand's card face: a card inside a sheet is not in the hand.
type Slot = { disabled?: boolean };

/**
 * What takes over a slot whose control went (a Market card bought and replaced): the peer now in `place`, or the one
 * before when it was last. When that peer cannot take focus (a refill out of reach), another control of the same slot
 * does (`alongside`: the card's Inspect lens), so the player stays where they were. Only a slot with nothing that can
 * take focus passes to the nearest peer that can, after it first. Null when the slot is gone or nothing can.
 */
export function slotTarget<T extends Slot>(peers: readonly T[], place: number, alongside: (peer: T) => readonly T[] = () => []): T | null {
  const start = Math.min(place, peers.length - 1);
  const mate = peers[start]?.disabled ? alongside(peers[start]).find((control) => control !== peers[start] && !control.disabled) : undefined;
  if (mate) return mate;
  for (let step = 0; step < peers.length; step += 1) {
    for (const at of [start + step, start - step]) if (peers[at] && !peers[at].disabled) return peers[at];
  }
  return null;
}

type Named = { getAttribute: (name: string) => string | null; textContent: string | null };

/** A sheet's Close control: the button whose name starts with "Close". */
export const closeControl = <T extends Named>(buttons: readonly T[]): T | null =>
  buttons.find((button) => /^close\b/i.test((button.getAttribute("aria-label") ?? button.textContent ?? "").trim())) ?? null;

/** A control's role class: its class names less the state ones (`is-*`, `has-*`) that come and go, such as is-selected. */
export const roleClass = (className: string): string => className.split(/\s+/).filter((name) => name && !/^(is|has)-/.test(name)).join(" ");

type SheetScene<T> = { peers: readonly T[]; place: number; buttons: readonly T[]; sheet: T; alongside?: (peer: T) => readonly T[] };

/**
 * Where focus goes in a sheet still open whose control went: its peer in that slot, else the sheet's Close control,
 * else its first enabled button (a decision sheet has neither a tabindex nor a Close), else the sheet itself.
 */
export function sheetFallback<T extends Slot & Named>({ peers, place, buttons, sheet, alongside }: SheetScene<T>): T {
  return slotTarget(peers, place, alongside) ?? closeControl(buttons) ?? buttons.find((button) => !button.disabled) ?? sheet;
}

/** The buttons of `sheet` that share `group`, its lost control's role class (none when that control had no role class). */
const peersIn = (sheet: HTMLElement, group: string) => (group ? [...sheet.querySelectorAll<HTMLButtonElement>("button")].filter((button) => roleClass(button.className) === group) : []);

function inSheetTarget(sheet: HTMLElement, peer: { group: string; place: number } | null): HTMLElement {
  return sheetFallback<HTMLElement & Slot>({ peers: peer ? peersIn(sheet, peer.group) : [], place: peer?.place ?? 0, buttons: [...sheet.querySelectorAll<HTMLButtonElement>("button")], sheet,
    // The slot is the peer's own box: a Market card's Buy button and its Inspect lens.
    alongside: (peer) => [...(peer.parentElement?.querySelectorAll<HTMLButtonElement>("button") ?? [])] });
}

const handCards = () => [...document.querySelectorAll<HTMLElement>(HAND_CARD)].filter((card) => !card.closest(SHEET));

/** Keeps the mat's focus on the mat; returns `heading`, the mat's turn heading, for chaining. */
export function useMatFocusKeeper<T extends HTMLElement>(heading: RefObject<T | null>, yourTurn: boolean): RefObject<T | null> {
  const last = useRef<HTMLElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  // The sheet the last focused control sat in, if any: a control can go while its sheet stays open.
  const lastSheet = useRef<HTMLElement | null>(null);
  // The focused control's place among its peers in that sheet (the same class: the Market's cards).
  const sheetPeer = useRef<{ group: string; place: number } | null>(null);
  // The hand as it was when one of its cards last had focus: that card's place and how many cards there were.
  const handSeen = useRef<{ place: number; size: number } | null>(null);
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const from = event.relatedTarget as HTMLElement | null;
      const sheet = target.closest?.(SHEET);
      opener.current = !sheet ? null : from && sheet.contains(from) ? opener.current : from;
      if (target.matches?.(HAND_CARD) && !sheet) { const cards = handCards(); handSeen.current = { place: cards.indexOf(target), size: cards.length }; }
      else if (!keepsHandPlace(target)) handSeen.current = null;
      last.current = target;
      lastSheet.current = sheet as HTMLElement | null;
      const group = roleClass(target.className);
      sheetPeer.current = sheet ? { group, place: peersIn(sheet as HTMLElement, group).indexOf(target as HTMLButtonElement) } : null;
    };
    // A control that is removed loses focus too; wait a tick, then only a control still on the page counts as moved off.
    const onFocusOut = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const related = event.relatedTarget;
      setTimeout(() => { if (last.current === target && movedOffByPlayer({ target, related, active: document.activeElement, body: document.body })) last.current = null; });
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => { document.removeEventListener("focusin", onFocusIn); document.removeEventListener("focusout", onFocusOut); };
  }, []);
  // After every render of the mat: the step that removed the focused control has just been drawn.
  useEffect(() => {
    if (!last.current || last.current.isConnected) return;
    last.current = null;
    const hand = handCards();
    const played = handSeen.current && hand.length < handSeen.current.size ? handSeen.current.place : null;
    const openSheet = lastSheet.current?.isConnected ? lastSheet.current : null;
    const target = focusReturnTarget({ openSheet: openSheet && inSheetTarget(openSheet, sheetPeer.current), opener: opener.current, hand, played, yourTurn, heading: heading.current, active: document.activeElement, body: document.body });
    if (target) handSeen.current = null;
    target?.focus({ preventScroll: true });
  });
  return heading;
}
