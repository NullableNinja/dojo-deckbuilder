// The phone mat's hand: the fan along the bottom, and the card stood up to read before it is played.

import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { EngineCard } from "./clash-engine.ts";
import { CardPicture, cardKind, hpText, tourCard, type MatCard } from "./mat-parts";
import { type PreviewLine } from "./mat-view.ts";
import { carePackageCardWords } from "../play/care-package";
import { CarePackageMark } from "../play/care-package-parts";
import { RefinedMark, refinedCardWords } from "../cards/refined-mark";
import { fanSlots, handCardWidth, pressMoved, spotlightSlots, uprightIndex, wideSlots } from "./hand-layouts";
import { fitHand } from "./hand-fit";
import { markHandSwipeSeen, useHandLayout } from "./hand-layout-setting";
import { liftedWhy, PhoneHandCard, playStateOf, useBadgedFace, useHandCardSpeech } from "./phone-hand-card";
import { isPlayLock, whyChip, type HandWhy, type WhyReason } from "./why-chip.ts";
import type { PhoneHand } from "./phone-mat";
import { haptic } from "../ui/haptics.ts";
import "./phone-stand.css";
import { afterNextPaint, pressThenRun } from "./press-then-run.ts";

/** A small buzz as an extra cue (never the only one). Skipped where unsupported and whenever motion is reduced. */
function buzz(still: boolean, pattern: number | number[] = 8) {
  if (!still) haptic(pattern);
}

// ---------- Hand ----------

/** A card stood up from the keyboard or a screen reader: focus goes to the dock's play button, so a second Enter plays
 *  it, as one did before the stood card moved above the hand (mat-clunky PR 1 review). */
function focusDockPlay(framesLeft = 6) {
  // The mat hears of the pick after the paint (press-then-run.ts), so the button can take a frame or two to arrive.
  window.requestAnimationFrame(() => {
    const play = document.querySelector<HTMLButtonElement>('.phone-mat .pm-dock [data-tour="dock-use"]');
    if (play) play.focus(); else if (framesLeft > 0) focusDockPlay(framesLeft - 1);
  });
}

/** Focus a card of the fan (after To hand puts the stood card back, focus lands where it went). */
export function focusHandCard(index: number) {
  window.requestAnimationFrame(() => document.querySelectorAll<HTMLButtonElement>(".phone-mat .pm-fan .pm-card")[index]?.focus({ preventScroll: true }));
}

/** The fan's width, and the height left for it when its hand is height-bound (the mat's CSS sets `--pm-hand-fit` there;
 *  upright the hand grows to fit its cards, so there is no room to measure). `standing` re-measures when a card stands
 *  or goes back: sideways the stood card takes room above the fan (app/mat/phone-stand.css). With nothing standing the
 *  fan is the hand's only block, so its room is the hand's whole inner height: measured from where the fan sits, the
 *  room would be the fan's own height, and a hand that shrank its cards to fit its width could never grow them again. */
function useFanBox<T extends HTMLElement>(standing: boolean) {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<{ width: number; room: number | null }>({ width: 360, room: null });
  useLayoutEffect(() => {
    const element = ref.current;
    const hand = element?.parentElement;
    if (!element || !hand) return;
    const measure = () => {
      const bound = getComputedStyle(hand).getPropertyValue("--pm-hand-fit").trim() === "height";
      const inner = () => { const style = getComputedStyle(hand); return hand.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom); };
      const room = !bound ? null : standing ? hand.clientHeight - element.offsetTop : inner();
      setBox((last) => last.width === element.clientWidth && last.room === room ? last : { width: element.clientWidth, room });
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(hand);
    return () => observer.disconnect();
  }, [standing]);
  return [ref, box] as const;
}

const SWIPE_PLAY = 72;
/** The width of the picked card's empty slot while it stands above the hand (phone-stand.css draws it). */
const EMPTY_SLOT_W = 64;
/** The fan's left edge the upright card keeps clear: the Hand list button (phone-mat.css) and a little air. */
const HAND_LIST_ROOM = 64;
/** How far a spotlight card behind moves: up clear of the dock while a card stands, else down a little when it can't be
 *  played now (as well as its ✕ NOT NOW mark). Sideways it stays put: there each card's height is its step in the hand
 *  (hand-layouts.ts), and a card sunk 14px would cover the band of the card behind it and drop off the screen's foot. */
const BEHIND_LIFT = { standing: -20, notNow: 14 };
const LONG_PRESS_MS = 480;
const SWIPE_BROWSE = 44;

/** `listButton`: Hand list sits in the hand's top row. Held sideways it is the dock's instead (phone-mat.tsx). */
export function PhoneHandFan({ hand, why, still, deck, discard, riffle, onInspect, onList, listButton, auto }: { hand: PhoneHand; onList: () => void; listButton: boolean; why: HandWhy; still: boolean; deck: number; discard: number; riffle?: ReactNode; onInspect: (card: MatCard) => void; auto: { pickId: string | null } | null }) {
  const { cards, hint, preview, play } = hand;
  // While Auto plays, the hand is only to look at: nothing is playable, a tap reads the card, and the card Auto is
  // about to play stands up out of the fan instead of a card you picked.
  // A pick shows in the fan at once, from the fan's own state; the mat learns of it after that frame is painted (the
  // dock, its preview and the table's redraw are the heavy part of a pick), and the fan's own pick then gives way.
  const [pickedNow, setPickedNow] = useState<{ id: string | null; over: string | null } | null>(null);
  const shownPick = pickedNow && pickedNow.over === hand.selectedId ? pickedNow.id : hand.selectedId;
  const selectedId = auto ? null : shownPick;
  // The hand as it is when the paint has passed: a quick second tap may have played the picked card in the meantime.
  const handNow = useRef(cards);
  handNow.current = cards;
  const select = auto ? () => undefined : (id: string | null) => {
    setPickedNow({ id, over: hand.selectedId });
    afterNextPaint(() => {
      setPickedNow(null);
      if (id === null || handNow.current.some((card) => card.instanceId === id)) hand.select(id);
    });
  };
  const enabled = auto ? () => false : hand.enabled;
  const [fanRef, { width, room }] = useFanBox<HTMLOListElement>(Boolean(selectedId && cards.some((card) => card.instanceId === selectedId)));
  const layout = useHandLayout();
  const selectedIndex = cards.findIndex((card) => card.instanceId === selectedId);
  const selected = selectedIndex >= 0 ? cards[selectedIndex] : null;
  // A height-bound hand is a phone held sideways. Idle, the fan's cards fit its width either way (hand-layouts.ts).
  // Upright the fitted width holds while a card stands, so a tap never resizes the fan; sideways a card standing takes
  // room above the fan and the cards fit its height alone, as before (hand-fit.ts, LIH-13).
  const idle = !selected;
  const sideways = room !== null && idle;
  const standsSideways = room !== null && !idle;
  // The fit tries each width against every upright position: worked out again only when its inputs change. Upright a
  // tap changes none of them.
  const { cardWidth, loose } = useMemo(() => fitHand(layout, handCardWidth(layout, width, cards.length), room, { width, count: cards.length, leftReserve: HAND_LIST_ROOM }, standsSideways), [layout, width, room, cards.length, standsSideways]);
  // The fan answers a tap in its own frame (the pick, its aria-pressed, the focus); the standing card, a whole card
  // face, is built in the next, deferred pass, and only ever for the card picked now (docs/decisions/speed-battle.md, B22).
  const standingId = useDeferredValue(selected?.instanceId ?? null);
  const standing = selected && standingId === selected.instanceId ? selected : null;
  // The spotlight's upright card: the picked one, Auto's next play, the one last brought up, else the first playable.
  const [peekId, setPeekId] = useState<string | null>(null);
  const peekIndex = layout !== "spotlight" ? -1 : uprightIndex(cards.map((card) => ({ id: card.instanceId!, playable: enabled(card), junk: card.subtype === "Junk", action: hand.action(card) })), { picked: selectedId, autoPick: auto?.pickId ?? null, peek: peekId });
  const slots = layout === "wide" ? wideSlots(cards.length, width, cardWidth) : layout === "spotlight" ? spotlightSlots(cards.length, peekIndex, width, cardWidth, selected ? { uprightWidth: EMPTY_SLOT_W } : sideways ? { sideways } : { leftReserve: HAND_LIST_ROOM, keepCorners: !loose }) : fanSlots(cards.length, width, cardWidth);
  const pickAt = (index: number) => {
    if (auto) return;
    const card = cards[Math.max(0, Math.min(cards.length - 1, index))];
    if (!card) return;
    // In the spotlight a swipe or an arrow brings a card upright; a tap picks it.
    if (layout === "spotlight" && !selected) { if (card.instanceId !== peekId) { setPeekId(card.instanceId!); buzz(still, 4); } return; }
    if (card.instanceId !== selectedId) { select(card.instanceId!); buzz(still, 4); }
  };

  // The stood card goes back into the fan, and focus lands on its slot.
  const putBack = () => { select(null); if (selectedIndex >= 0) focusHandCard(selectedIndex); };
  useOutsideTap(Boolean(selected), putBack);

  const { onDown, onMove, onUp } = useSideScrub(fanRef, slots, layout, pickAt);

  const onKey = (event: ReactKeyboardEvent<HTMLOListElement>) => {
    // Arrows move on from the card in focus (in the spotlight, the upright one), else the picked card.
    const focused = [...(fanRef.current?.querySelectorAll<HTMLButtonElement>(".pm-card") ?? [])].findIndex((button) => button === document.activeElement);
    const from = Math.max(0, focused >= 0 ? focused : layout === "spotlight" && selectedIndex < 0 ? peekIndex : selectedIndex);
    const to = ({ ArrowRight: from + 1, ArrowLeft: from - 1, Home: 0, End: cards.length - 1 } as Record<string, number>)[event.key];
    if (to === undefined) return;
    event.preventDefault();
    pickAt(to);
    window.requestAnimationFrame(() => fanRef.current?.querySelectorAll<HTMLButtonElement>(".pm-card")[Math.max(0, Math.min(cards.length - 1, to))]?.focus());
  };

  return <section className="pm-hand" data-hand={layout} data-fit={loose ? "loose" : undefined} aria-label="Your hand" style={{ "--pm-card-w": `${cardWidth}px` } as CSSProperties}>
    {!auto && !hand.answering && <LockTab reasons={cards.map((card) => why(card.instanceId))} onList={onList} />}
    <p className="pm-piles"><span>Deck {deck}{riffle}</span><span>Discard {discard}</span></p>
    {listButton && <button type="button" className="pm-hand-list-trigger" aria-haspopup="dialog" onClick={onList}>Hand list</button>}
    <ol ref={fanRef} className="pm-fan pf-fan" data-pager-ignore="" aria-label={`Your hand, ${cards.length} card${cards.length === 1 ? "" : "s"}. ${auto ? "Auto is playing it; tap a card to read it." : hand.heading}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
      {cards.map((card, index) => {
        const playable = enabled(card);
        const isSelected = card.instanceId === selectedId;
        const spotlit = layout === "spotlight" && Boolean(slots[index].behind);
        const lift = !spotlit ? undefined : selected ? BEHIND_LIFT.standing : playable || sideways ? undefined : BEHIND_LIFT.notNow;
        return <PhoneHandCard key={card.instanceId} card={card} index={index} count={cards.length} slot={slots[index]} playable={playable} lift={lift} width={layout === "spotlight" && isSelected ? EMPTY_SLOT_W : undefined} why={why(card.instanceId)} answering={Boolean(hand.answering)} selected={isSelected}
          action={playable ? hint(card) : undefined} preview={playable ? preview(card) : null} auto={auto ? { pick: auto.pickId === card.instanceId } : null}
          onPress={(byKeyboard) => { if (auto) onInspect(card as MatCard); else if (isSelected) putBack(); else { select(card.instanceId!); if (byKeyboard) focusDockPlay(); } }} />;
      })}
    </ol>
    {standing && selected && <StandPager position={selectedIndex + 1} total={cards.length} onBrowse={(step) => pickAt(selectedIndex + step)} />}
    {standing && selected && <StandingCard key={selected.instanceId} card={selected} playable={enabled(selected)} why={why(selected.instanceId)} action={hint(selected)} preview={enabled(selected) ? preview(selected) : null} answering={Boolean(hand.answering)} still={still}
      onPlay={() => { buzz(still, [6, 30, 12]); pressThenRun(null, () => play(selected)); }} onBrowse={(step) => pickAt(selectedIndex + step)} onInspect={() => onInspect(selected as MatCard)} />}
  </section>;
}

/** Sliding a finger sideways along the fan flips through the hand; the card under the finger stands up. */
function useSideScrub(fanRef: RefObject<HTMLOListElement | null>, slots: { x: number }[], layout: string, pickAt: (index: number) => void) {
  const scrub = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);
  const indexAt = (clientX: number) => {
    const box = fanRef.current?.getBoundingClientRect();
    if (!box) return -1;
    const x = clientX - (box.left + box.width / 2);
    let best = -1, distance = Infinity;
    slots.forEach((slot, index) => { const gap = Math.abs(slot.x - x); if (gap < distance) { best = index; distance = gap; } });
    return best;
  };
  const onDown = (event: ReactPointerEvent<HTMLOListElement>) => { if (event.pointerType !== "mouse" && layout !== "rail") scrub.current = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false }; };
  const onMove = (event: ReactPointerEvent<HTMLOListElement>) => {
    const now = scrub.current;
    if (!now || now.id !== event.pointerId) return;
    const dx = event.clientX - now.x, dy = event.clientY - now.y;
    if (!now.active && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { now.active = true; event.currentTarget.setPointerCapture(event.pointerId); markHandSwipeSeen(); }
    if (now.active) pickAt(indexAt(event.clientX));
  };
  const onUp = () => { scrub.current = null; };
  return { onDown, onMove, onUp };
}

/** One tab over the hand when a play locks cards ("2 LOCKED · STAPLED HIGH", mat-clunky PR 3): it opens the hand list,
 *  where each card says why. It stands on its own, outside the fan's per-card chips. */
function LockTab({ reasons, onList }: { reasons: WhyReason[]; onList: () => void }) {
  const locks = reasons.filter(isPlayLock);
  if (!locks.length) return null;
  const cause = whyChip(locks[0]);
  const count = locks.filter((reason) => whyChip(reason) === cause).length;
  return <button type="button" className="pm-lock-tab" aria-haspopup="dialog" onClick={onList} aria-label={`${count} card${count === 1 ? "" : "s"} locked: ${cause.toLowerCase()}. Open the hand list to see why.`}>
    <b>{count} LOCKED</b><span className="pm-lock-dot" aria-hidden="true"> · </span>{cause}
  </button>;
}

/** The numbers under the stood card. Your own HP bar sits under the card, so a Defense or Reaction says its projection
 *  in words too; an Attack's shows as the ghost on the opponent's bar, in view above. */
function standPreviewWords(preview: PreviewLine) {
  const yours = preview.whose === "you" ? hpText(preview) : null;
  return yours ? `${yours} · ${preview.detail}` : preview.detail;
}

/** The verb the stood card's hint and name use: its action word, else "answer" or "play". */
const standVerb = (action: string | undefined, answering: boolean) => (action ?? (answering ? "answer" : "play")).toLowerCase();

/**
 * Puts the stood card back when the player presses plain mat: not the card, the fan, its tools, the dock, a control,
 * a fighter or a strip, or an open dialog (mat-clunky PR 1). Escape stays with the mat (match-table.tsx).
 */
function useOutsideTap(active: boolean, putBack: () => void) {
  const latest = useRef(putBack);
  latest.current = putBack;
  useEffect(() => {
    if (!active) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      // Only plain mat puts it back: a press on anything with its own job (a fighter, a strip, Log, Menu, a target)
      // does that job and leaves the card standing.
      if (!target?.closest(".phone-mat") || target.closest(".pm-stand, .pm-stand-tools, .pm-fan, .pm-dock, .pm-top, .pm-hud, .pm-fighter, button, a, input, select, summary, [role='button'], [role='radio'], dialog[open]")) return;
      latest.current();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [active]);
}

/** The stood card's ‹ n of N › pager, in the hand's top row between Hand list and the piles (mat-clunky PR 1). */
function StandPager({ position, total, onBrowse }: { position: number; total: number; onBrowse: (step: number) => void }) {
  return <div className="pm-stand-tools pm-stand-browse" role="group" aria-label="Browse hand">
    <button type="button" onClick={() => onBrowse(-1)} aria-label="Previous card" disabled={position === 1}>‹</button>
    <span aria-live="polite">{position} of {total}</span>
    <button type="button" onClick={() => onBrowse(1)} aria-label="Next card" disabled={position === total}>›</button>
  </div>;
}

/**
 * The card you picked, stood up above the fan so it can be read (the Design Lab's hand treatment); it never covers the
 * hand (mat-clunky PR 1). Swipe it up to play it, or use the dock's button; tap it, or press long, to read every word
 * in the inspector. Its damage shows as a ghost on the HP bar it hits, and Read and To hand ride in the dock (W2-14).
 */
function StandingCard({ card, playable, why, action, preview, answering, still, onPlay, onBrowse, onInspect }: { card: EngineCard; playable: boolean; why: WhyReason; action?: string; preview: PreviewLine | null; answering: boolean; still: boolean; onPlay: () => void; onBrowse: (step: 1 | -1) => void; onInspect: () => void }) {
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [leaving, setLeaving] = useState(false);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const moved = useRef(false);
  const ready = playable && drag.y <= -SWIPE_PLAY;
  // A long press opens the whole card in the inspector, like the Read button.
  const press = useRef<number | undefined>(undefined);
  const pressed = useRef(false);
  useEffect(() => () => window.clearTimeout(press.current), []);
  const onDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; moved.current = false; pressed.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    window.clearTimeout(press.current);
    press.current = window.setTimeout(() => { if (!moved.current) { pressed.current = true; buzz(still, 6); onInspect(); } }, LONG_PRESS_MS);
  };
  const onMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const from = start.current;
    if (!from || from.id !== event.pointerId) return;
    if (pressMoved(event.clientX - from.x, event.clientY - from.y)) { moved.current = true; window.clearTimeout(press.current); }
    const x = event.clientX - from.x, y = Math.min(0, event.clientY - from.y);
    // A card that cannot be played only lifts a little, so the swipe never promises a play it cannot make.
    setDrag({ x: Math.abs(x) > Math.abs(y) ? x : 0, y: playable ? Math.max(y, -SWIPE_PLAY * 1.6) : Math.max(y, -16) });
  };
  const onCancel = () => { window.clearTimeout(press.current); start.current = null; setDrag({ x: 0, y: 0 }); };
  const onUp = () => {
    window.clearTimeout(press.current);
    const now = drag;
    start.current = null;
    setDrag({ x: 0, y: 0 });
    if (playable && now.y <= -SWIPE_PLAY) { setLeaving(true); window.setTimeout(onPlay, still ? 0 : 140); return; }
    if (Math.abs(now.x) >= SWIPE_BROWSE) onBrowse(now.x < 0 ? 1 : -1);
  };
  const state = playStateOf(playable, why);
  const speech = useHandCardSpeech(card, state);
  const badged = useBadgedFace(card);
  const verb = standVerb(action, answering);
  return <div className={`pm-stand${ready ? " is-ready" : ""}${leaving ? " is-leaving" : ""}${playable ? " is-playable" : ""}${badged ? " is-digital" : ""}`} style={{ "--dx": `${drag.x}px`, "--dy": `${drag.y}px`, "--tilt": `${drag.x / 24}deg` } as CSSProperties}>
    <div className="pm-stand-row">
      <button type="button" className={`pm-stand-card pm-card--${cardKind(card)}`} {...tourCard("standing-card", card)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
        onClick={() => { if (!moved.current && !pressed.current) onInspect(); }}
        aria-label={`${speech}${refinedCardWords(card)}${carePackageCardWords(card)}. ${playable ? `Swipe up or use the dock to ${verb}. Press to read it.` : `${liftedWhy(card, why)} Press to read it.`}`}>
        <CardPicture card={card} lazy={false} state={state} />
        <CarePackageMark card={card} />
        <RefinedMark card={card} />
      </button>
    </div>
    <p className={`pm-stand-hint${playable ? "" : " is-why"}`} aria-hidden="true">{playable ? <><span className="pm-swipe-arrow">↑</span> Swipe up to {verb} · tap to read</> : liftedWhy(card, why)}{preview && <small className="pm-stand-why">{standPreviewWords(preview)}</small>}</p>
  </div>;
}
