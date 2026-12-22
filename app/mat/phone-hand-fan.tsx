// The phone mat's hand: the fan along the bottom, and the card stood up to read before it is played.

import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { EngineCard } from "./clash-engine.ts";
import { CardPicture, cardKind, hpText, tourCard, type MatCard } from "./mat-parts";
import { type PreviewLine } from "./mat-view.ts";
import { carePackageCardWords } from "../play/care-package";
import { CarePackageMark } from "../play/care-package-parts";
import { RefinedMark, refinedCardWords } from "../cards/refined-mark";
import { fanSlots, fitCardWidth, handCardWidth, pressMoved, spotlightSlots, uprightIndex, wideSlots } from "./hand-layouts";
import { useHandLayout } from "./hand-layout-setting";
import { liftedWhy, PhoneHandCard, playStateOf, useBadgedFace, useHandCardSpeech } from "./phone-hand-card";
import { isPlayLock, whyChip, type HandWhy, type WhyReason } from "./why-chip.ts";
import type { PhoneHand } from "./phone-mat";
import { haptic } from "../ui/haptics.ts";
import { afterNextPaint } from "./press-then-run.ts";

/** A small buzz as an extra cue (never the only one). Skipped where unsupported and whenever motion is reduced. */
function buzz(still: boolean, pattern: number | number[] = 8) {
  if (!still) haptic(pattern);
}

// ---------- Hand ----------

/** Focus a card of the fan (after To hand puts the stood card back, focus lands where it went). */
export function focusHandCard(index: number) {
  window.requestAnimationFrame(() => document.querySelectorAll<HTMLButtonElement>(".phone-mat .pm-fan .pm-card")[index]?.focus({ preventScroll: true }));
}

/** The fan's width, and the height left for it when its hand is height-bound (the mat's CSS sets `--pm-hand-fit` there;
 *  upright the hand grows to fit its cards, so there is no room to measure). */
function useFanBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<{ width: number; room: number | null }>({ width: 360, room: null });
  useLayoutEffect(() => {
    const element = ref.current;
    const hand = element?.parentElement;
    if (!element || !hand) return;
    const measure = () => {
      const bound = getComputedStyle(hand).getPropertyValue("--pm-hand-fit").trim() === "height";
      const room = bound ? hand.clientHeight - element.offsetTop : null;
      setBox((last) => last.width === element.clientWidth && last.room === room ? last : { width: element.clientWidth, room });
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(hand);
    return () => observer.disconnect();
  }, []);
  return [ref, box] as const;
}

const SWIPE_PLAY = 72;
const LONG_PRESS_MS = 480;
const SWIPE_BROWSE = 44;

export function PhoneHandFan({ hand, why, still, deck, discard, riffle, onInspect, onList, auto }: { hand: PhoneHand; onList: () => void; why: HandWhy; still: boolean; deck: number; discard: number; riffle?: ReactNode; onInspect: (card: MatCard) => void; auto: { pickId: string | null } | null }) {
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
  const [fanRef, { width, room }] = useFanBox<HTMLOListElement>();
  const layout = useHandLayout();
  const cardWidth = fitCardWidth(layout, handCardWidth(layout, width, cards.length), room);
  const selectedIndex = cards.findIndex((card) => card.instanceId === selectedId);
  const selected = selectedIndex >= 0 ? cards[selectedIndex] : null;
  // The fan answers a tap in its own frame (the pick, its aria-pressed, the focus); the standing card, a whole card
  // face, is built in the next, deferred pass, and only ever for the card picked now (docs/decisions/speed-battle.md, B22).
  const standingId = useDeferredValue(selected?.instanceId ?? null);
  const standing = selected && standingId === selected.instanceId ? selected : null;
  // The spotlight's upright card: the picked one, Auto's next play, the one last brought up, else the first playable.
  const [peekId, setPeekId] = useState<string | null>(null);
  const [handTip, setHandTip] = useState(true);
  const peekIndex = layout !== "spotlight" ? -1 : uprightIndex(cards.map((card) => ({ id: card.instanceId!, playable: enabled(card), junk: card.subtype === "Junk" })), { picked: selectedId, autoPick: auto?.pickId ?? null, peek: peekId });
  const slots = layout === "wide" ? wideSlots(cards.length, width, cardWidth) : layout === "spotlight" ? spotlightSlots(cards.length, peekIndex, width, cardWidth) : fanSlots(cards.length, width, cardWidth);
  const pickAt = (index: number) => {
    if (auto) return;
    setHandTip(false);
    const card = cards[Math.max(0, Math.min(cards.length - 1, index))];
    if (!card) return;
    // In the spotlight a swipe or an arrow brings a card upright; a tap picks it.
    if (layout === "spotlight" && !selected) { if (card.instanceId !== peekId) { setPeekId(card.instanceId!); buzz(still, 4); } return; }
    if (card.instanceId !== selectedId) { select(card.instanceId!); buzz(still, 4); }
  };

  // Sliding a finger sideways along the fan flips through the hand; the card under the finger stands up.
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
    if (!now.active && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { now.active = true; event.currentTarget.setPointerCapture(event.pointerId); }
    if (now.active) pickAt(indexAt(event.clientX));
  };
  const onUp = () => { scrub.current = null; };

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

  return <section className="pm-hand" data-hand={layout} aria-label="Your hand" style={{ "--pm-card-w": `${cardWidth}px` } as CSSProperties}>
    {!auto && !hand.answering && <LockTab reasons={cards.map((card) => why(card.instanceId))} onList={onList} />}
    {handTip && !auto && cards.length > 1 && !selected && !cards.some((card) => isPlayLock(why(card.instanceId))) && <p className="pm-hand-tip">Swipe sideways to browse</p>}
    <p className="pm-piles"><span>Deck {deck}{riffle}</span><span>Discard {discard}</span></p>
    <button type="button" className="pm-hand-list-trigger" aria-haspopup="dialog" onClick={onList}>Hand list</button>
    <ol ref={fanRef} className="pm-fan pf-fan" data-pager-ignore="" aria-label={`Your hand, ${cards.length} card${cards.length === 1 ? "" : "s"}. ${auto ? "Auto is playing it; tap a card to read it." : hand.heading}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
      {cards.map((card, index) => {
        const playable = enabled(card);
        const isSelected = card.instanceId === selectedId;
        return <PhoneHandCard key={card.instanceId} card={card} index={index} count={cards.length} slot={slots[index]} playable={playable} why={why(card.instanceId)} answering={Boolean(hand.answering)} selected={isSelected}
          action={playable ? hint(card) : undefined} preview={playable ? preview(card) : null} auto={auto ? { pick: auto.pickId === card.instanceId } : null}
          onPress={() => { setHandTip(false); if (auto) onInspect(card as MatCard); else if (isSelected && playable) play(card); else select(isSelected ? null : card.instanceId!); }} />;
      })}
    </ol>
    {standing && selected && <StandingCard key={selected.instanceId} card={selected} playable={enabled(selected)} why={why(selected.instanceId)} action={hint(selected)} preview={enabled(selected) ? preview(selected) : null} answering={Boolean(hand.answering)} still={still} position={selectedIndex + 1} total={cards.length}
      onPlay={() => { buzz(still, [6, 30, 12]); play(selected); }} onBrowse={(step) => pickAt(selectedIndex + step)} onInspect={() => onInspect(selected as MatCard)} />}
  </section>;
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

/**
 * The card you picked, stood up out of the fan so it can be read (the Design Lab's hand treatment), with its ‹ n of N ›
 * pager at its lower edge. Swipe it up to play it, sideways to flip to the next card, tap it to read every word in the
 * inspector. Its damage shows as a ghost on the HP bar it hits, and Read and To hand ride in the dock (design study W2-14).
 */
function StandingCard({ card, playable, why, action, preview, answering, still, position, total, onPlay, onBrowse, onInspect }: { card: EngineCard; playable: boolean; why: WhyReason; action?: string; preview: PreviewLine | null; answering: boolean; still: boolean; position: number; total: number; onPlay: () => void; onBrowse: (step: 1 | -1) => void; onInspect: () => void }) {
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
  const verb = (action ?? (answering ? "answer" : "play")).toLowerCase();
  return <div className={`pm-stand${ready ? " is-ready" : ""}${leaving ? " is-leaving" : ""}${playable ? " is-playable" : ""}${badged ? " is-digital" : ""}`} style={{ "--dx": `${drag.x}px`, "--dy": `${drag.y}px`, "--tilt": `${drag.x / 24}deg` } as CSSProperties}>
    <div className="pm-stand-row">
      <button type="button" className={`pm-stand-card pm-card--${cardKind(card)}`} {...tourCard("standing-card", card)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
        onClick={() => { if (moved.current || pressed.current) return; if (playable) { setLeaving(true); window.setTimeout(onPlay, still ? 0 : 140); } else onInspect(); }}
        aria-label={`${speech}${refinedCardWords(card)}${carePackageCardWords(card)}. ${playable ? `Tap again to ${verb}, or swipe up.` : `${liftedWhy(card, why)} Tap to read it.`}`}>
        <CardPicture card={card} lazy={false} state={state} />
        <CarePackageMark card={card} />
        <RefinedMark card={card} />
      </button>
    </div>
    <div className="pm-stand-browse" role="group" aria-label="Browse hand">
      <button type="button" onClick={() => onBrowse(-1)} aria-label="Previous card" disabled={position === 1}>‹</button>
      <span aria-live="polite">{position} of {total}</span>
      <button type="button" onClick={() => onBrowse(1)} aria-label="Next card" disabled={position === total}>›</button>
    </div>
    <p className={`pm-stand-hint${playable ? "" : " is-why"}`} aria-hidden="true">{playable ? <><span className="pm-swipe-arrow">↑</span> Swipe up or tap to {verb}</> : liftedWhy(card, why)}{preview && <small className="pm-stand-why">{standPreviewWords(preview)}</small>}</p>
  </div>;
}
