// The table mat's own hooks (app/mat/match-table.tsx): the moments it times (a promotion, a restarted bout's heading,
// the computer's next move), the keys it answers, and the reader that turns new engine events into a beat on screen.
// Each is called where its block used to sit in the component, so the mat's effects still run in the same order.
import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { softFailure } from "../platform/soft-failure.ts";
import { landFocus } from "../ui/focus-landing";
import { whatNeedsYou } from "./auto-battle-ui";
import { comboOffersOpenAtOnce, commentaryEnabled } from "../platform/local-toggle";
import { haptic } from "../ui/haptics.ts";
import { playFoleyCues } from "../ui/paper-foley";
import { foleyCuesFor, IMPACT_TICK_MS, landsOn } from "./foley-cues";
import { brokenItems } from "./durability";
import { commentaryFor, type CommentaryLine } from "./commentary";
import { arenaMomentsIn } from "./arena-moment";
import { beatLength, botWait } from "./pose-sequence.ts";
import { beatAtSpeed, type AutoSpeed } from "./auto-battle-controls.ts";
import { findCardName, vfxFor } from "./mat-vfx.ts";
import type { EngineAction, EngineGame, EnginePending, EngineSession } from "./engine-session.ts";
import type { DeskView } from "./mat-parts";
export { useMatFocusKeeper } from "./mat-focus-keeper.ts";

/** How long the mat holds a promotion (the BELT UP! moment) before the Upgrade desk returns. */
export const PROMOTION_CEREMONY_MS = 1900;

/**
 * Fetches the card inspector's chunk once the mat is idle, so the first Inspect of a match opens at once instead of after
 * up to 0.9s of nothing on a phone (mobile audit mat-14). Harmless if it fails: the lazy component loads it on demand.
 */
export function usePreloadInspector() {
  useEffect(() => {
    const load = () => { void import("../cards/card-inspector").catch((error) => softFailure("card-inspector-preload", error)); };
    const idle = (window as Window & { requestIdleCallback?: (run: () => void) => number }).requestIdleCallback;
    if (idle) { idle(load); return; }
    const timer = window.setTimeout(load, 1200);
    return () => window.clearTimeout(timer);
  }, []);
}

/**
 * Take over from the start: once the first bell's face-off is over, focus goes to the mat's heading (§3.11). The opening
 * scene's reveal hands focus back to its chip when it closes, so the heading waits while anything is `held` on screen.
 */
export function useHeadingFocusAfterRestart(restarted: boolean | undefined, held: boolean, facingOff = false) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingFocused = useRef(false);
  useEffect(() => {
    if (!restarted || headingFocused.current || held) return;
    const timer = window.setTimeout(() => { headingFocused.current = true; headingRef.current?.focus(); }, 120);
    return () => window.clearTimeout(timer);
  }, [restarted, held]);
  useFocusAfterFaceOff(facingOff, headingRef);
  return headingRef;
}

const FACE_OFF_SETTLE_MS = 200;

/**
 * The face-off's "Fight!" closes it and takes the focused button with it. A scene card that opens next takes focus
 * itself (the Daily's); with none (a Job Board bout), focus would stay on <body>. It goes to what needs the player
 * (the same order as taking the seat back from Auto: auto-battle-ui.tsx), else to the mat's heading (A11Y-D29), on a
 * page the player has used (focus-landing.ts).
 */
function useFocusAfterFaceOff(facingOff: boolean, heading: RefObject<HTMLElement | null>) {
  const wasFacingOff = useRef(facingOff);
  useEffect(() => {
    const closed = wasFacingOff.current && !facingOff;
    wasFacingOff.current = facingOff;
    if (!closed) return undefined;
    const timer = window.setTimeout(() => {
      if (document.querySelector("dialog:modal")) return;
      landFocus(whatNeedsYou(null) ?? heading.current);
    }, FACE_OFF_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [facingOff, heading]);
}

type CeremonyOptions = {
  session: EngineSession;
  seat: number;
  deskView: DeskView | null;
  setDeskView: (update: (current: DeskView | null) => DeskView | null) => void;
  act: (action: EngineAction) => void;
  still: boolean;
};

/**
 * A promotion is a moment: the desk steps aside so the mat's promotion (and the fighter's Belt Up pose) is seen, then the
 * desk returns to the step you promoted from, where a receipt shows what the new Belt gave you, so the rest of Ascend
 * (and any Focus the Belt granted) is still spent without starting the review over. A question the promotion asked (its
 * Combo draft sheet) is answered first: the desk waits behind it, so only one sheet is ever open.
 */
export function usePromotionCeremony({ session, seat, deskView, setDeskView, act, still }: CeremonyOptions) {
  const ceremony = useRef<number | undefined>(undefined);
  const deskAfterChoice = useRef<DeskView | null>(null);
  useEffect(() => () => window.clearTimeout(ceremony.current), []);
  const returnToDesk = (view: DeskView) => {
    if (session.game.phase !== "Ascend" || session.game.activePlayer !== seat || session.game.winner !== null) return;
    if (session.game.pendingChoice?.playerId === seat) { deskAfterChoice.current = view; return; }
    setDeskView((current) => current ?? view);
  };
  const deskAct = (action: EngineAction) => {
    const returnTo = deskView ?? "belt";
    act(action);
    if (action.type !== "promote") return;
    setDeskView(() => null);
    window.clearTimeout(ceremony.current);
    ceremony.current = window.setTimeout(() => returnToDesk(returnTo), still ? 400 : PROMOTION_CEREMONY_MS);
  };
  /** The desk a promotion stepped away from comes back once its draft sheet is answered. */
  const deskAfterAnswer = () => {
    const view = deskAfterChoice.current;
    if (!view) return;
    deskAfterChoice.current = null;
    returnToDesk(view);
  };
  return { deskAct, deskAfterAnswer };
}

/** A new Breakthrough offer stays a quiet chip unless the player asked (Settings) to see Combo offers at once. */
export function useComboOfferAtOnce(standingOfferId: string | null, open: () => void) {
  const offerOpenAtOnce = comboOffersOpenAtOnce.use();
  const shownOffer = useRef<string | null>(null);
  useEffect(() => {
    if (!standingOfferId || shownOffer.current === standingOfferId) return;
    shownOffer.current = standingOfferId;
    if (offerOpenAtOnce) open();
  }, [standingOfferId]); // eslint-disable-line react-hooks/exhaustive-deps
}

type PacingOptions = {
  session: EngineSession;
  seat: number;
  tick: number;
  beatUntil: MutableRefObject<number>;
  still: boolean;
  /** Anything on screen that the computer waits behind: the face-off, the Care Package, the Forge tryout's end, Auto. */
  waits: { facingOff: boolean; packOpen: boolean; draftTrialComplete: boolean; autoOn: boolean; sceneReveal: unknown };
  autoChoice?: (game: EngineGame, pending: EnginePending) => string | null;
  afterMove: () => void;
};

/**
 * The computer seat (and automatic Honor) moves one visible beat at a time, and never before the moment on screen has
 * played out: a hit, block or K.O. is seen whole, then a short rest, then the next move. Called after the effects reader
 * (useMatTimers), so a beat that just started is already counted.
 */
export function useBotPacing({ session, seat, tick, beatUntil, still, waits, autoChoice, afterMove }: PacingOptions) {
  const game = session.game;
  const over = game.winner !== null;
  const { facingOff, packOpen, draftTrialComplete, autoOn, sceneReveal } = waits;
  useEffect(() => {
    const wait = botWait(beatUntil.current - performance.now(), still);
    if (sceneReveal) return;
    // A friend who is not at this device may have left standing orders for their defense windows.
    const standing = !over && game.pendingChoice && game.pendingChoice.playerId !== seat && autoChoice ? autoChoice(game, game.pendingChoice) : null;
    if (standing) {
      const timer = window.setTimeout(() => { session.choose(standing); afterMove(); }, wait);
      return () => window.clearTimeout(timer);
    }
    // While Auto holds the seat it paces both seats itself (useAutoSeat).
    if (over || facingOff || packOpen || draftTrialComplete || autoOn || session.humanToAct()) return;
    const timer = window.setTimeout(() => { session.stepBots(); afterMove(); }, wait);
    return () => window.clearTimeout(timer);
  }, [tick, over, facingOff, packOpen, autoOn, draftTrialComplete, sceneReveal]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Escape puts a standing card down, then lowers the raised hand, unless a sheet or dialog is open to take it. */
export function useEscapeLowersHand(modalOpen: boolean, selectedId: string | null, handOpen: boolean, deselect: () => void, lowerHand: () => void) {
  useEffect(() => {
    if (modalOpen || (!selectedId && !handOpen)) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || (event.target instanceof Element && event.target.closest("dialog[open]"))) return;
      if (selectedId) deselect();
      else lowerHand();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, selectedId, handOpen]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Phones: the hand is a fixed tray over the page, so bring the clash, its preview and the readout into view above it
 * when a strike arrives or a card is picked. Instant under reduced motion.
 */
export function useClashInView(shellRef: RefObject<HTMLElement | null>, answering: boolean, selectedId: string | null, still: boolean) {
  useEffect(() => {
    if (!(answering || selectedId) || !window.matchMedia("(max-width: 760px)").matches) return;
    shellRef.current?.querySelector(".combat-stage > .impact-readout")?.scrollIntoView({ block: "nearest", behavior: still || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [answering, selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
}

type BeatReaderOptions = {
  game: EngineGame;
  seat: number;
  seenEvents: MutableRefObject<number>;
  autoOn: boolean;
  autoSpeed: AutoSpeed;
  still: boolean;
  toast: (note: { kind: "warning"; eyebrow: string; title: string; message: string; duration: number }) => void;
  addCommentary: (calls: CommentaryLine[]) => void;
};

/**
 * Reads the engine events since the last beat (app/mat/use-mat-timers.ts calls it): sound, the strike's haptic tick,
 * break notices and the commentary, then the moment the arena plays and how long it holds the screen.
 */
export function beatReader({ game, seat, seenEvents, autoOn, autoSpeed, still, toast, addCommentary }: BeatReaderOptions) {
  return () => {
    const firstIndex = seenEvents.current;
    const fresh = game.events.slice(firstIndex);
    seenEvents.current = game.events.length;
    playFoleyCues(foleyCuesFor(fresh, seat));
    // A tick under the thumb as a strike lands (guarded: never with quiet effects or reduced motion; sound and the
    // arena say it too).
    if (landsOn(fresh, seat, { auto: autoOn })) haptic(IMPACT_TICK_MS);
    const broken = brokenItems(fresh).map((broke) => `${broke.player === seat ? "Your" : `${game.players[broke.player]?.character.name ?? "The opponent"}'s`} ${findCardName(game, broke.card)}`);
    if (broken.length) toast({ kind: "warning", eyebrow: "Durability", title: "Snap!", message: `${broken.join(" and ")} ${broken.length === 1 ? "breaks and goes" : "break and go"} to Scrap.`, duration: 4200 });
    if (commentaryEnabled.get()) {
      const calls = commentaryFor(fresh, firstIndex, { fighter: (who) => typeof who === "number" ? game.players[who]?.character.name ?? "A fighter" : "A fighter", card: (id) => typeof id === "string" ? findCardName(game, id) : "a card", hp: (who) => typeof who === "number" ? game.players[who]?.hp ?? 0 : 0 });
      if (calls.length) addCommentary(calls);
    }
    const moment = vfxFor(fresh, game, game.definition.progression.belts, seat);
    if (!moment) return null;
    const arenaMoments = arenaMomentsIn(fresh, firstIndex);
    const full = Math.max(beatLength({ kinds: [moment.human, moment.computer], damage: moment.impact?.damage, cue: true }, still), moment.promotion && !still ? PROMOTION_CEREMONY_MS : 0);
    // At 2x and 4x the beats Auto watches play faster too (docs/auto-battle-plan.md §3.6).
    return { moment: { ...moment, arenaMoments }, ms: autoOn ? beatAtSpeed(full, autoSpeed) : full };
  };
}
