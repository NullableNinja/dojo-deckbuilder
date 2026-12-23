// Where focus goes when the control that had it leaves the mat (A11Y-D36): a decision sheet answered, a card played,
// a dock button swapped for the next step. The browser drops focus to <body>, where a screen reader says nothing and
// the next Tab starts at the top of the page. A sheet hands focus back to the control it opened over. After a play,
// while it is still the player's turn (whenever the game waits on them, an answer to a strike included), the next
// card in the hand takes it: the played card's place, or the one before when the last card went, so a keyboard
// player keeps their place and plays on. The play's result is still announced by the mat's live region. An empty
// hand, a passed turn or any other step hands focus to the turn heading. A focus the player still has, or one they
// moved off the mat themselves (a tap on blank paper), is never moved.

import { useEffect, useRef, type RefObject } from "react";
import { focusDropped } from "../ui/focus-landing.ts";

type Returnable = { isConnected?: boolean; getClientRects?: () => ArrayLike<unknown> };

/** The mat's own sheets: not native dialogs, so the browser hands nothing back when they close. */
const SHEET = '[role="dialog"][aria-modal="true"]';
/** The player's hand cards, on the phone mat and the desk mat. */
const HAND_CARD = "[data-hand-card]";

const onPage = (element: Returnable | null): boolean => Boolean(element?.isConnected && element.getClientRects?.().length);

type ReturnScene<T> = { opener: T | null; hand: readonly T[]; played: number | null; yourTurn: boolean; heading: T | null; active: unknown; body: unknown };

/**
 * The element to give focus to once its control has gone, or null to leave focus where it is. `played` is the place
 * in the hand of a card that has left it since a hand card last had focus, or null when no card left.
 */
export function focusReturnTarget<T extends Returnable>({ opener, hand, played, yourTurn, heading, active, body }: ReturnScene<T>): T | null {
  if (!focusDropped(active as Element | null, body as Element | null)) return null;
  if (opener !== body && onPage(opener)) return opener;
  const shown = hand.filter(onPage);
  if (played !== null && yourTurn && shown.length) return shown[Math.min(played, shown.length - 1)];
  return heading;
}

const handCards = () => [...document.querySelectorAll<HTMLElement>(HAND_CARD)];

/** Keeps the mat's focus on the mat; returns `heading`, the mat's turn heading, for chaining. */
export function useMatFocusKeeper<T extends HTMLElement>(heading: RefObject<T | null>, yourTurn: boolean): RefObject<T | null> {
  const last = useRef<HTMLElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  // The hand as it was when one of its cards last had focus: that card's place and how many cards there were.
  const handSeen = useRef<{ place: number; size: number } | null>(null);
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const from = event.relatedTarget as HTMLElement | null;
      const sheet = target.closest?.(SHEET);
      opener.current = !sheet ? null : from && sheet.contains(from) ? opener.current : from;
      if (target.matches?.(HAND_CARD)) { const cards = handCards(); handSeen.current = { place: cards.indexOf(target), size: cards.length }; }
      last.current = target;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);
  // After every render of the mat: the step that removed the focused control has just been drawn.
  useEffect(() => {
    if (!last.current || last.current.isConnected) return;
    last.current = null;
    const hand = handCards();
    const played = handSeen.current && hand.length < handSeen.current.size ? handSeen.current.place : null;
    const target = focusReturnTarget({ opener: opener.current, hand, played, yourTurn, heading: heading.current, active: document.activeElement, body: document.body });
    if (target) handSeen.current = null;
    target?.focus({ preventScroll: true });
  });
  return heading;
}
