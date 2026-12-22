// Pack opening with suspense (docs/collection-packs-plan.md, section 3). The beats: the paper bag arrives on the
// counter; you tear it (tap, click, Enter); the cards are dealt face down; cards that hold something good glow before
// they turn (the reveal plan, engine/economy/collection.mjs revealPlan); you flip them one by one (tap a card, or Enter/Space
// on the focused card, focus then moving to the next), a teased card holding its breath first and a foil shimmering as
// it turns; then the summary. Only a pack that completes its series gets the stamp, the confetti and the certificates.
//
// In the career the pack is filed before the bag appears, so leaving early loses nothing. "Reveal all" turns every
// remaining card at once. Reduced motion (the system, the site setting or the caller's `still`): no drop, tear, deal,
// glow animation, shimmer or confetti; the bag is still a button, the cards arrive face down at once and flips are
// instant. A loan (the Care Package) is opened for one bout and filed nowhere; the Card of the Day is one card.
//
// A face-up card is read, not flipped again: a tap (or Enter/Space) opens the Dossier for it (app/collection/pack-card-dossier.tsx,
// the Card Library's inspector), in the printing it was pulled in and as a foil when it came foil, paging through the
// cards that are up. Closing it (Escape, the close button, the scrim) leaves the reveal exactly as it was and puts focus
// back on the card that was read; while it is open the ceremony's own Escape and focus trap stand aside.
//
// This file owns the beats and their state; the modal behaviour, the card row and the footer are in
// app/collection/pack-ceremony-parts.tsx.
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { RevealPlan } from "../career/career";
import { plural } from "../career/career-labels";
import type { UnlockSource } from "./collection";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { closeReading, readingNeighbours, readTarget, tapRevealCard } from "./pack-reading";
import type { SeriesCompletion } from "./pack-reveal";
import { prefersReducedMotion } from "../ui/paper-toast-context";
import type { CardEntry } from "../shell/search";
import { haptic } from "../ui/haptics";
import { playFoley } from "../ui/paper-foley";
import { revealHaptic, TEAR_HAPTIC } from "./pack-haptics";
import { PaperConfetti } from "../ui/paper-confetti";
import { PaperBag } from "./paper-bag";
import { holdCelebrations, markCelebrated } from "./series-celebration";
import { completionAnnouncement, SeriesCertificates } from "./series-certificates";
import "./foil.css";
import "./pack-ceremony.css";
import { useShellHold } from "../shell/shell-busy-hooks";
import { useBackCloses } from "../shell/use-back-closes";
import { LAYER, TopLayer } from "../shell/top-layer";
import { closeLabel, eyebrowFor, PackCardRow, PackCeremonyFooter, slotsFor, useCeremonyModal, type Phase, type Slot } from "./pack-ceremony-parts";
import { sealedPackLines } from "./pack-contents.ts";

const PackCardDossier = lazyWithRetry(() => import("./pack-card-dossier"));

type PackCeremonyProps = {
  source: UnlockSource;
  cards: CardEntry[];
  /** Changes for every pack so the bag and the deal replay. */
  packNumber: number;
  remaining: number;
  /** "career": a real pack, already in the collection. "preview": a free pack, nothing saved. "loan": cards for one bout only. */
  mode: "career" | "preview" | "loan";
  /** Booster Tickets left after this pack (career only). */
  tickets?: number;
  imageUrlFor: (card: CardEntry) => string;
  /** A card drawn as its digital face instead of an image (Second Printing cards). */
  faceFor?: (card: CardEntry) => ReactNode | null;
  /** The card's art alone, cropped square in the phone's reveal strip (design study W2-20); without it the strip shows the card. */
  artFor?: (card: CardEntry) => string | null;
  /** Open another pack; without it (the first pack, a one-off) the ceremony offers no other. */
  onKeepGoing?: () => void;
  onDone: () => void;
  /** The reveal reached its summary (each pack once): the Pack Counter marks the pack seen. */
  onSeen?: () => void;
  /** Where focus goes on close when the opener is gone or disabled (the claim it opened swapped it out, say). */
  returnFocus?: () => HTMLElement | null;
  /** One special card from the Card of the Day: no ticket, no "open another". */
  daily?: boolean;
  /** Cards in this pack that arrived foil. */
  foils?: string[];
  /** The caller's own motion setting asks for stillness (a match's Combat motion). */
  still?: boolean;
  /** The reveal order and teasers; without one, cards turn in the order given with no teasers. */
  plan?: RevealPlan;
  /** Set when this pack completed its series: the last beat shows the rewards, with confetti. */
  completion?: SeriesCompletion | null;
  /** "Iron Wall 30 / 42" for the summary line. */
  progress?: { owned: number; total: number };
  /** The collection key a card is read by in the Dossier (`SP:<id>` for a Second Printing card); its catalogId by default. */
  cardKeyOf?: (card: CardEntry) => string;
};

const DEFAULT_MS = { plain: 450, teased: 700, hold: 250, shimmer: 900 };

const catalogKey = (card: CardEntry) => card.catalogId;

type Ms = typeof DEFAULT_MS;
type Later = (delay: number, run: () => void) => void;

/** The ceremony's timers (none under reduced motion) and its deferred focus moves. */
function useCeremonyClock(reduced: boolean, dialogRef: RefObject<HTMLDivElement | null>, readingRef: RefObject<number | null>) {
  const timers = useRef<number[]>([]);
  const later: Later = (delay, run) => {
    if (reduced || delay <= 0) { run(); return; }
    timers.current.push(window.setTimeout(run, delay));
  };
  /** Focus a control of the ceremony on the next frame, unless a card is being read then (the Dossier keeps focus). */
  const focusSoon = (selector: string) => {
    window.requestAnimationFrame(() => {
      if (readingRef.current === null) dialogRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    });
  };
  const clearTimers = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.length = 0;
  };
  return { timers, later, focusSoon, clearTimers };
}

type TurnsClock = { later: Later; focusSoon: (selector: string) => void; clearTimers: () => void; reduced: boolean };

/** The cards turning face up. Flips overlap (a quick tapper never has a tap swallowed), so the cards started and
 * turned live in refs, not in a closure that a later timer would read stale. `onAllTurned` runs once, after the last. */
function useCardTurns(slots: Slot[], ms: Ms, { later, focusSoon, clearTimers, reduced }: TurnsClock, onAllTurned: () => void) {
  const [flipped, setFlipped] = useState<ReadonlySet<number>>(() => new Set());
  const [turning, setTurning] = useState<ReadonlySet<number>>(() => new Set());
  const [spotlight, setSpotlight] = useState<number | null>(null);
  const started = useRef<Set<number>>(new Set());
  const turned = useRef<Set<number>>(new Set());
  const finished = useRef(false);

  const finish = () => {
    if (finished.current || turned.current.size < slots.length) return;
    finished.current = true;
    onAllTurned();
  };
  /** Turn one card. Another tap may start the next card while this one is still turning. */
  const flip = (index: number) => {
    if (started.current.has(index)) return;
    started.current.add(index);
    const slot = slots[index];
    const nextDown = slots.findIndex((_, other) => !started.current.has(other));
    if (nextDown >= 0) focusSoon(`.pack-card-button[data-index="${nextDown}"]`);
    setTurning((current) => new Set(current).add(index));
    later(slot.teaser ? ms.hold : 0, () => {
      playFoley(slot.foil ? "chime" : "card", slot.teaser ? 1 : 0.8);
      const buzz = revealHaptic(slot);
      if (buzz !== null && !reduced) haptic(buzz);
      turned.current.add(index);
      setFlipped(new Set(turned.current));
      setSpotlight(index);
      later(slot.teaser ? ms.teased : ms.plain, () => {
        setTurning((current) => { const rest = new Set(current); rest.delete(index); return rest; });
        finish();
      });
    });
  };
  const revealAll = () => {
    clearTimers();
    slots.forEach((_, index) => { started.current.add(index); turned.current.add(index); });
    setTurning(new Set()); setFlipped(new Set(turned.current)); setSpotlight(slots.length - 1);
    playFoley("shuffle", 0.8);
    finish();
  };
  const reset = () => {
    setFlipped(new Set()); setTurning(new Set()); setSpotlight(null);
    started.current = new Set(); turned.current = new Set(); finished.current = false;
  };
  return { flipped, turning, spotlight, turned, flip, revealAll, reset };
}

type CeremonyWordsInput = {
  phase: Phase; slots: Slot[]; flipped: ReadonlySet<number>; faceDown: number; career: boolean; daily: boolean; loan: boolean;
  sourceName: string; progress?: { owned: number; total: number }; completion: SeriesCompletion | null;
};

/** The words around the reveal: the summary line, the live announcement and the footer note. */
function ceremonyWords({ phase, slots, flipped, faceDown, career, daily, loan, sourceName, progress, completion }: CeremonyWordsInput) {
  const summaryLine = loan ? "Shuffled into your deck for this bout. Gone when it ends."
    : daily ? "Yours to keep. It is in your collection now."
      : `${slots.length} collected${progress ? ` · ${sourceName} ${progress.owned} / ${progress.total}` : ""}`;
  const turnedNames = slots.filter((_, index) => flipped.has(index)).map((slot) => `${slot.card.name}${slot.foil ? " (foil)" : ""}`);
  const announcement = phase === "sealed" ? `${sourceName}: a sealed pack. Tear it open to deal the cards face down.${career && !daily ? " Its cards are already in your collection." : ""}`
    : phase === "dealt" ? (turnedNames.length ? `${turnedNames.join(", ")}.` : `${plural(slots.length, "card")} face down.${slots.some((slot) => slot.teaser) ? " Something good is in there." : ""}`)
      : `${summaryLine}.${completion ? ` ${completionAnnouncement(completion.seriesName, completion.rewards)}` : ""}`;
  const allUp = phase !== "sealed" && faceDown === 0;
  const footNote = phase === "summary" ? summaryLine : phase === "dealt" ? (allUp ? "" : `${faceDown} face down · tap a card or press Enter`) : "";
  return { announcement, footNote, allUp };
}

type StageProps = {
  phase: Phase; source: UnlockSource; slots: Slot[]; daily: boolean; reduced: boolean; packNumber: number; showNew: boolean; allUp: boolean;
  completion: SeriesCompletion | null; turns: Pick<ReturnType<typeof useCardTurns>, "flipped" | "turning" | "spotlight">;
  face: (card: CardEntry) => ReactNode; art?: (card: CardEntry) => string | null; cardLabel: (slot: Slot, index: number) => string; tapCard: (index: number) => void; onTear: () => void;
};

/** The table: the sealed bag, then the dealt row with its spotlight, then the completion certificates. */
function CeremonyStage({ phase, source, slots, daily, reduced, packNumber, showNew, allUp, completion, turns, face, art, cardLabel, tapCard, onTear }: StageProps) {
  const { flipped, turning, spotlight } = turns;
  const shown = spotlight !== null ? slots[spotlight] : null;
  return <div className={`pack-ceremony-stage${shown ? " has-spotlight" : ""}`} key={packNumber}>
    {phase === "sealed" && <button type="button" className="pack-bag-button" onClick={onTear} aria-label={`Tear open ${source.name}`}>
      <PaperBag name={source.name} note={daily ? "Today's special issue" : `${slots.length} ${slots.length === 1 ? "card" : "cards"} inside`} size="lg" look={source.look} />
      <span className="pack-sealed-hint">Tap the bag to tear it open</span>
    </button>}
    {phase !== "sealed" && <>
      {!reduced && <div className="pack-burst" aria-hidden="true" />}
      {phase === "summary" && completion && <div className="pack-completion"><SeriesCertificates seriesName={completion.seriesName} rewards={completion.rewards} /></div>}
      {shown && (phase === "dealt" || !completion) && <div className={`pack-spotlight${shown.foil ? " is-foil" : ""}`} aria-hidden="true" key={spotlight}>
        {/* A pointer shortcut to the card in the row below (that button is the keyboard and screen reader route). */}
        <span className="pack-spotlight-card" onClick={() => spotlight !== null && tapCard(spotlight)}>{face(shown.card)}{shown.foil && <span className="foil-sheen pack-card-foil" />}</span>
        {shown.teaser && <span className={`pack-teaser-stamp is-${shown.teaser.glow}`}>{shown.teaser.stamp}</span>}
      </div>}
      <PackCardRow slots={slots} flipped={flipped} turning={turning} spotlight={spotlight} showNew={showNew} face={face} art={art} cardLabel={cardLabel} tapCard={tapCard} />
      {allUp && <p className="pack-read-hint">Tap a card to read it</p>}
    </>}
  </div>;
}

type DossierProps = {
  slots: Slot[]; reading: number; flipped: ReadonlySet<number>; from: string; note: string; still: boolean;
  cardKeyOf: (card: CardEntry) => string; onRead: (index: number | null) => void; onClose: () => void; onShown: (shown: boolean) => void;
};

/** The face-up card being read, with its neighbours one step away. */
function CeremonyDossier({ slots, reading, flipped, from, note, still, cardKeyOf, onRead, onClose, onShown }: DossierProps) {
  const read = slots[reading];
  const neighbours = readingNeighbours({ faceUp: flipped, reading }, slots.length);
  return <Suspense fallback={null}><PackCardDossier
    target={readTarget(cardKeyOf(read.card), read.foil)}
    from={from} note={note}
    positionLabel={`Card ${reading + 1} of ${slots.length}`}
    previousName={neighbours.previous !== null ? slots[neighbours.previous].card.name : undefined}
    nextName={neighbours.next !== null ? slots[neighbours.next].card.name : undefined}
    onPrevious={neighbours.previous !== null ? () => onRead(neighbours.previous) : undefined}
    onNext={neighbours.next !== null ? () => onRead(neighbours.next) : undefined}
    onClose={onClose} onShown={onShown} still={still} /></Suspense>;
}

type FlowInput = { slots: Slot[]; ms: Ms; reduced: boolean; completion: SeriesCompletion | null; dialogRef: RefObject<HTMLDivElement | null> };

/** The face-up card open in the Dossier. A ref too, so the ceremony's key handler (bound once) can stand aside. */
function useReading() {
  const [reading, setReading] = useState<number | null>(null);
  const readingRef = useRef<number | null>(null);
  readingRef.current = reading;
  return { reading, setReading, readingRef };
}

/** The ceremony's steps: sealed, dealt (cards turning, one read at a time in the Dossier), then the summary. */
function useCeremonyFlow({ slots, ms, reduced, completion, dialogRef }: FlowInput) {
  const [phase, setPhase] = useState<Phase>("sealed");
  const { reading, setReading, readingRef } = useReading();
  // Whether the Dossier is actually on screen: until it is, the ceremony keeps Escape and its focus trap.
  const dossierShown = useRef(false);
  const clock = useCeremonyClock(reduced, dialogRef, readingRef);
  const { later, focusSoon } = clock;
  const summaryWaiting = useRef(false);
  // Escape while the Dossier's card data loads cancels the read (set to stopReading below, once it is defined).
  const stopReadingRef = useRef<() => void>(() => undefined);
  const showSummary = () => {
    setPhase("summary");
    if (completion) playFoley("fanfare", 1, reduced ? 0 : 300);
    focusSoon(".pack-ceremony-actions .button.primary");
  };
  // The last beat waits while a card is being read (a quick second tap on the last card): it plays, once, when the
  // Dossier closes, never under it.
  const onAllTurned = () => {
    later(450, () => {
      if (readingRef.current !== null) summaryWaiting.current = true;
      else showSummary();
    });
  };
  const turns = useCardTurns(slots, ms, { ...clock, reduced }, onAllTurned);
  const { turned, flip } = turns;

  const tear = () => {
    if (phase !== "sealed") return;
    playFoley("rip", 1.2);
    if (!reduced) haptic(TEAR_HAPTIC);
    if (!reduced) slots.forEach((_, index) => playFoley("slide", 0.6, 500 + index * 140));
    setPhase("dealt");
    focusSoon(".pack-card-button");
  };

  /** A tap on a card: a face-down card flips, a face-up card opens in the Dossier. */
  const tapCard = (index: number) => {
    const { tap } = tapRevealCard({ faceUp: turned.current, reading }, index);
    if (tap.kind === "read") setReading(index); else flip(index);
  };

  /** Close the Dossier: the reveal is as it was, and focus goes back to the card that was read. */
  const stopReading = () => {
    const { focus } = closeReading({ faceUp: turned.current, reading });
    setReading(null);
    readingRef.current = null;
    if (summaryWaiting.current) { summaryWaiting.current = false; showSummary(); return; }
    if (focus !== null) focusSoon(`.pack-card-button[data-index="${focus}"]`);
  };

  stopReadingRef.current = stopReading;

  const resetForPack = () => {
    setPhase("sealed"); turns.reset(); setReading(null);
    summaryWaiting.current = false;
    focusSoon(".pack-bag-button");
  };
  return { phase, reading, setReading, readingRef, dossierShown, stopReadingRef, timers: clock.timers, turns, tear, tapCard, stopReading, resetForPack };
}

/** The ceremony's head: the series, its tagline and, on a sealed career booster, what is in it (app/collection/pack-contents.ts). */
function CeremonyHead({ eyebrow, source, phase, sealed, closeLabel, onDone }: { eyebrow: string; source: UnlockSource; phase: Phase; sealed: string[] | null; closeLabel: string; onDone: () => void }) {
  return <header className="pack-ceremony-head">
    <span className="eyebrow">{eyebrow}</span>
    <h2 id="pack-ceremony-title">{source.name}</h2>
    {phase === "sealed" && <p>{source.tagline}</p>}
    {phase === "sealed" && sealed && <p className="pack-ceremony-contents"><b>What's in this pack</b> {sealed.join(" ")}</p>}
    {phase !== "summary" && <button type="button" className="pack-ceremony-close" onClick={onDone} aria-label={closeLabel}><span aria-hidden="true">×</span></button>}
  </header>;
}

export function PackCeremony({ source, cards, packNumber, remaining, mode, tickets = 0, imageUrlFor, faceFor, artFor, onKeepGoing, onDone, onSeen, returnFocus, daily = false, foils = [], still = false, plan, completion = null, progress, cardKeyOf = catalogKey }: PackCeremonyProps) {
  useShellHold("pack");
  useBackCloses("pack-ceremony", true, onDone);
  const career = mode === "career";
  const loan = mode === "loan";
  const canKeepGoing = Boolean(onKeepGoing) && !daily && !loan && remaining > 0 && (!career || tickets > 0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const returnFocusRef = useRef(returnFocus);
  returnFocusRef.current = returnFocus;
  const reduced = still || prefersReducedMotion();
  const ms = { ...DEFAULT_MS, ...plan?.flipMs };
  const slots = slotsFor(cards, plan, foils);
  const flow = useCeremonyFlow({ slots, ms, reduced, completion, dialogRef });
  const { phase, reading, readingRef, dossierShown, stopReadingRef, timers, turns, tapCard, stopReading, resetForPack } = flow;
  const { flipped } = turns;
  const faceDown = slots.map((_, index) => index).filter((index) => !flipped.has(index));

  // While the pack opening is on screen the page-wide celebration waits. A completion counts as celebrated only once
  // its last beat has been shown here; closed earlier, the page-wide celebration plays it when the hold is released.
  useLayoutEffect(() => holdCelebrations(), []);
  useEffect(() => {
    if (phase !== "summary") return;
    if (completion) markCelebrated([completion.seriesId]);
    onSeen?.();
  }, [phase, completion]); // eslint-disable-line react-hooks/exhaustive-deps

  useCeremonyModal({ dialogRef, readingRef, dossierShown, stopReadingRef, onDoneRef, returnFocusRef, timers });

  // Each new pack arrives sealed, with focus on the bag so Enter tears it.
  useEffect(() => resetForPack(), [packNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  const face = (card: CardEntry) => faceFor?.(card) ? <span className="pack-card-front pack-card-face">{faceFor(card)}</span> : <img className="pack-card-front" src={imageUrlFor(card)} alt="" decoding="async" />;
  const cardLabel = (slot: Slot, index: number) => flipped.has(index)
    ? `Read ${slot.card.name}.${career && !daily ? " New." : ""}${slot.foil ? " Foil." : ""}`
    : `Card ${index + 1} of ${slots.length}, face down${slot.teaser ? ", something good" : ""}. Flip it.`;
  const { announcement, footNote, allUp } = ceremonyWords({ phase, slots, flipped, faceDown: faceDown.length, career, daily, loan, sourceName: source.name, progress, completion });
  const eyebrow = eyebrowFor({ mode, daily, packNumber, series: career && progress ? { name: source.name, ...progress } : undefined });

  return <TopLayer rank={LAYER.sheet}><div className="pack-ceremony-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onDone()}>
    <div ref={dialogRef} className={`pack-ceremony is-${phase}${daily ? " pack-ceremony--daily" : ""}${reduced ? " is-still" : ""}`} role="dialog" aria-modal="true" aria-labelledby="pack-ceremony-title" aria-describedby="pack-ceremony-reveal">
      <CeremonyHead eyebrow={eyebrow} source={source} phase={phase} sealed={career && !daily ? sealedPackLines(source.id) : null} closeLabel={closeLabel(mode, daily)} onDone={onDone} />
      <CeremonyStage phase={phase} source={source} slots={slots} daily={daily} reduced={reduced} packNumber={packNumber} showNew={career && !daily} allUp={allUp}
        completion={completion} turns={turns} face={face} art={artFor} cardLabel={cardLabel} tapCard={tapCard} onTear={flow.tear} />
      <p className="sr-only" id="pack-ceremony-reveal" aria-live="polite">{announcement}</p>
      <PackCeremonyFooter phase={phase} footNote={footNote} ticketsLeft={career && !daily ? tickets : null} faceDown={faceDown.length} canKeepGoing={canKeepGoing} loan={loan} onTear={flow.tear} onRevealAll={turns.revealAll} onKeepGoing={onKeepGoing} onDone={onDone} />
    </div>
    {phase === "summary" && completion && !reduced && <PaperConfetti key={packNumber} seed={packNumber + slots.length} count={110} delay={150} gold />}
    {reading !== null && slots[reading] && <CeremonyDossier slots={slots} reading={reading} flipped={flipped} cardKeyOf={cardKeyOf} still={reduced}
      from={daily ? "Card of the day." : `Pulled from ${source.name}.`} note={`${eyebrow}.`}
      onRead={flow.setReading} onClose={stopReading} onShown={(shown) => { dossierShown.current = shown; }} />}
  </div></TopLayer>;
}
