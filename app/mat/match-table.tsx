// Quick Duel on the canonical engine. The engine owns every rule; this component renders its
// state with the Paper-Fu mat, offers the human seat its legal actions and choices, and lets the
// computer seat play through EngineSession. No rules live here.
import { carriedUpgrades } from "../forge/workshop-table";
import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { eventLabel, eventReturn } from "../result/match-events";
import { artistUrl, locationVariant, facingProps, fighterIllustrationUrl, hasLocationBackdrop, locationBackdropUrl, locationTheme, presentationSlug } from "../cards/card-art";
import { cardMotionDisabled } from "../cards/card-motion";
import { SceneReveal } from "../story/scene-reveal";
import { useSheetTabTrap } from "./sheet-tab-trap";
import { useCardMotion } from "../cards/use-card-motion";
import type { EngineCard } from "./clash-engine.ts";
import { sessionCardName, tableCardName, type CardNameSource } from "./session-card-name.ts";
import { EngineSession, type TableOptions, type EngineAction, type EngineGame, type EnginePending, type EngineSeat, type SavedSession } from "./engine-session.ts";
import { ASCEND_STATIONS, choicePrompt, choiceTitle, comboChip, draftSheet, promotionComboReward, standingOfferSheet, fightLog, fightLogEntries, findInstance, incomingAttack, latestExchange, livePreviews, matPhase, seatStats, statusLabels, type Exchange, type MatPhase, type PreviewLine } from "./mat-view.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { KnownCombosSheet, LoadoutPanel } from "../play/loadout-panel";
import { HitFeedback, type Impact } from "./hit-feedback";
import { FighterSprite, useFighterPose, type LivePose } from "./fighter-sprite";
import type { PoseId } from "./fighter-sprites";
import { BEAT_GAP_MS, beatLength } from "./pose-sequence.ts";
import { beltRequirements, beltRoad, promotionThisTurn, stripeStatus, type BeltRequirements, type BeltStop, type StripeStatus } from "../career/belt-progress.ts";
import { arenaCardDecor, arenaMomentsFor, type ArenaSeatState } from "./arena-card-fx";
import { statusTakesOverAttack, statusVfx, type StatusVfx } from "./status-cues";
import { foleyCuesFor } from "./foley-cues";
import { newMatSession, type MatLaunch } from "./mat-session.ts";
import { FaceOff } from "./face-off";
import { koStory } from "../replay/ko-story.ts";
import { MatchResult } from "../result/match-result";
import { banterMode, deliveryNote, useMatchCue } from "./banter-runtime";
import { titleName, useEquipped } from "../collection/cosmetics";
import { careerStore, economy } from "../career/career";
import { matchIdFor } from "../career/career";
import { commentaryFor, type CommentaryLine } from "./commentary";
import { CommentaryDesk, CommentaryTranscript } from "./commentary-desk";
import { commentaryEnabled } from "../platform/local-toggle";
import { matTourFacts } from "../learn/tour/mat-tour-facts.ts";
import { useTour } from "../learn/tour/use-tour.ts";
import { SpotlightTour } from "../learn/tour/spotlight-overlay";
import { FIRST_MATCH_TOUR } from "../learn/tour/tours.ts";
import { skipOrientation } from "../learn/orientation-launch.ts";
import { EventVerdict } from "../result/match-verdicts";
import { isRetiredSave } from "../play/retired-match.ts";
import { PROGRAM_REVISION, PROGRAM_SOURCE, sessionProgramEntry, type ProgramSource } from "../cards/program-entry.ts";
import { RetiredMatchNotice } from "../play/retired-match-notice";
import { DUEL_SAVE_KEY, finishSavedDuel, markUnattended } from "./auto-runner";
import { liveBout, type LiveOrigin, type ReleaseMode } from "./live-bout.ts";
import { OneBoutGate } from "./live-bout-gate";
import { browserDeps, fileFinishedMatch, type FiledMatch } from "../result/match-filing";
import { recordForgeMatch } from "../forge/forge-ledger-record";
import { finishedFacts, reelable } from "./auto-finished";
import { AutoReelLayer } from "./auto-finished-card";
import { navigate } from "../shell/routing";
import { EventContextStrip } from "./event-context-strip";
import { playFoleyCues, setFoleySettings, useFoleySettings } from "../ui/paper-foley";
import { BossTelegraphStrip } from "./boss-telegraph";
import { CharacterCard, type CharacterCardData } from "../cards/character-card";
import { CardPicture, ComboChip, GoesFirstNote, isDigitalCard, DockButton, tourCard, MomentumMeter, OfferChip, useHpTrail, type DeskView, type Vfx, type VfxKind, TargetChips, dockButtons, dockExtras, PHASE_WORD, PREVIEW_ICON, SeatContext, StatGlyph, actionHint, answerHint, bossTitle, cardKind, coachLine, dockLabel, handHeading, healthTier, healthTierWord, hpValueText, hpBand, hpMood, hpText, previewClass, previewSentence, primaryAction, useSeats, zoneText, type MatCard } from "./mat-parts";
import { PhoneDesk, PhoneMat, usePhoneMat, type PhoneDeskProps, type PhoneMatProps } from "./phone-mat";
import { brokenItems, buyLabel, durabilityOn, wearPrice, wearTableOf } from "./durability";
import { DurabilityStamp, useWearTable, WearGlyph, WearTableContext } from "./durability-parts";
import { carePackageCardWords, carePackageOf, carePackageOn } from "../play/care-package";
import { CarePackageMark, CarePackageNote, CarePackageReveal, CarePackageStamp } from "../play/care-package-parts";
import { RefinedMark, refinedCardWords } from "../cards/refined-mark";
import { hasDigitalFace, liftedWhy, playStateOf, useBadgedFace, useHandCardSpeech } from "./phone-hand-card";
import { handReasons, type HandWhy, type WhyReason } from "./why-chip.ts";
import { HAND_WINDOWS } from "../../engine/why-not.mjs";
import { usePaperToast } from "../ui/paper-toast-context";
import { AutoButton, AutoFinishedCard, AutoLogLines, AutoSeatLayer, AutoTakeOverBar, LeaveMatSheet, useAutoSeat } from "./auto-battle-ui";
import { AUTO_WORDS, autoFightLog, autoStyleOf, beatAtSpeed } from "./auto-battle-controls.ts";
import "./match-hand.css";
import "./hp-bar.css";
import "./ffa-ring.css";
import "./choice-dialog.css";
import { ComboOfferSheet } from "./combo-offer-sheet";
import { comboOffersOpenAtOnce } from "../platform/local-toggle";
import "./tablet-mat.css";
import { saveStorage } from "../platform/save-store.ts";
import { FightLogDialog } from "./fight-log-dialog";
import { DeckRiffle, ShuffleAnnouncer } from "./deck-shuffle";
import { ShellHold } from "../shell/shell-busy-hooks";
import { currentWorldVariant } from "../story/world-state.ts";
import { softFailure } from "../platform/soft-failure.ts";

const CardInspector = lazyWithRetry(() => import("../cards/card-inspector").then((module) => ({ default: module.CardInspector })));
/**
 * Fetches the card inspector's chunk once the mat is idle, so the first Inspect of a match opens at once instead of after
 * up to 0.9s of nothing on a phone (mobile audit mat-14). Harmless if it fails: the lazy component loads it on demand.
 */
function usePreloadInspector() {
  useEffect(() => {
    const load = () => { void import("../cards/card-inspector").catch((error) => softFailure("card-inspector-preload", error)); };
    const idle = (window as Window & { requestIdleCallback?: (run: () => void) => number }).requestIdleCallback;
    if (idle) { idle(load); return; }
    const timer = window.setTimeout(load, 1200);
    return () => window.clearTimeout(timer);
  }, []);
}


type TableProps = {
  session: EngineSession;
  sessionKey: number;
  agentName: string;
  guided: boolean;
  motion: "full" | "reduced" | "off";
  onSave: (session: EngineSession) => void;
  onExit: () => void;
  onRematch: () => void;
  /** Extra layers drawn over each fighter's art (lingering experimental effects). */
  seatOverlay?: (seat: EngineSeat) => ReactNode;
  /** Effects on a fighter's whole card: a class for the panel and a layer drawn over it (the experimental status-effects feature). */
  seatDecor?: (seat: EngineSeat) => { className?: string; panel?: ReactNode } | null;
  /** Change it to make the table re-read the game after an outside change (the experimental status-effects feature's console). */
  nudge?: number;
  /** Posing sprites instead of the fixed portrait (experimental fighter sprites). `pinned` holds a pose per seat id. */
  sprites?: { pinned?: Partial<Record<number, PoseId>>; onPose?: (seatId: number, live: LivePose) => void };
  /** The seat the mat is drawn for (0 against the computer; the seat to move in pass-and-play and postcards). */
  viewSeat?: number;
  /** The opponent's title on the HUD instead of "COMPUTER" (a friend's name). */
  opponentTitle?: string;
  /** A match between friends: no payroll, and the result names the winner instead of "you". */
  friendly?: boolean;
  /** No result certificate or payroll (a Kata Problem shows its own sheet). */
  resultless?: boolean;
  /** An activity's current objective, reserved in the phone layout above the fighters. */
  briefing?: ReactNode;
  /** Answers a decision for a human seat that is not here (a postcard friend's standing orders), or null to wait. */
  autoChoice?: (game: EngineGame, pending: EnginePending) => string | null;
  /** Take over from the start (docs/auto-battle-plan.md §3.5): the host mounts the same match from the first bell. */
  onRestartBout?: () => void;
  /** Auto has the seat and the page was hidden (true) or shown again (false): the host marks the save unattended. */
  onUnattended?: (unattended: boolean) => void;
  /**
   * Leave the mat with the match still on (docs/auto-battle-plan.md §1): hand it to Auto and go, or keep it for later.
   * A host that keeps a save passes both, and "Leave the mat" asks first; without them it abandons the match as before.
   */
  onHandOff?: () => void;
  onKeep?: () => void;
  /** The match was finished on Auto while its player was away, before this mat opened: the card waits over the arena. */
  finishedAway?: boolean;
  /** The bout was just started over (Take over from the start): focus goes to the mat's heading after the face-off. */
  restarted?: boolean;
  /** The bout came back from the pop-up (docs/auto-battle-reel-plan.md §3.4): the seat taken over, or Auto still playing. */
  returned?: ReleaseMode;
  /** The mat opened on a bout already finished, from a "See the result" that showed how it ended: no K.O. beat. */
  arrivedFinished?: boolean;
};

/** The mat's filing deps: the browser's stores, with the Forge ledger (already loaded here) recorded at once for the receipt. */
const matFilingDeps = () => browserDeps({ recordForge: (session) => recordForgeMatch(session) });

export const ENGINE_DUEL_STORAGE_KEY = DUEL_SAVE_KEY;
/** A launch can fix the seed, table and difficulty (the Daily Bout, puzzles, Case Files); otherwise the player's settings apply. */
export type QuickDuelStart = MatLaunch | "resume";

type QuickDuelMatProps = Omit<TableProps, "session" | "sessionKey" | "onSave"> & { start: QuickDuelStart; startKey: number; rulesVersion: string; table: TableOptions; difficulty: string };

function readSaved(): SavedSession | null {
  try { return JSON.parse(saveStorage.getItem(ENGINE_DUEL_STORAGE_KEY) ?? "null") as SavedSession | null; } catch { return null; }
}

function clearSaved() {
  try { saveStorage.removeItem(ENGINE_DUEL_STORAGE_KEY); } catch { /* storage blocked: nothing was saved */ }
}

/** `retired`: the match asked for is a retired First Printing match (app/play/retired-match.ts), so the mat shows the one
 * message instead of a table; `kept` when it is the mat's own save, which the message's Remove clears. */
type Opening = { session: EngineSession | null; finishedAway: boolean; returned?: ReleaseMode; arrivedFinished?: boolean; retired?: { kept: boolean } };

/**
 * The session a mat opens with: a launch's new match, a finished save to show its result ("See the result" on the
 * card), or the saved duel. A bout handed back from the pop-up is the very session it was playing (no replay,
 * docs/auto-battle-reel-plan.md §3.1). A save left to Auto (unattended) is not resumed: the table plays it to its end at
 * once and opens on the "Your fighter finished the bout" card (docs/auto-battle-plan.md §3.7). It only reads, so it may
 * run twice; the mat lets go of the pop-up's session once it is mounted.
 */
function openingSession(start: QuickDuelStart, options: { rulesVersion: string; table: TableOptions; difficulty: string }): Opening {
  if (start !== "resume") {
    if (start.restore && isRetiredSave(start.restore)) return { session: null, finishedAway: false, retired: { kept: false } };
    const session = start.restore ? EngineSession.restore(start.restore) : newMatSession(start, { ...options, player: careerStore.get().state?.profileId ?? "" });
    // A finished save opened by "See the result" (the Auto pop-up's card): the player saw the ending already.
    return { session, finishedAway: false, arrivedFinished: Boolean(start.restore && session?.over) };
  }
  const saved = readSaved();
  if (!saved?.setup || saved.setup.rulesVersion !== options.rulesVersion) return { session: null, finishedAway: false };
  if (isRetiredSave(saved)) return { session: null, finishedAway: false, retired: { kept: true } };
  const released = liveBout().peekReleased(saved);
  if (released) return { session: released.session, finishedAway: false, returned: released.mode };
  const session = EngineSession.restore(saved);
  return { session, finishedAway: Boolean(saved.unattended && session?.allOnAuto()) };
}

/**
 * A mat for a match: while a bout plays in the pop-up, a new match asks first (One bout at a time, §3.6); taking that
 * bout over opens this mat on it instead.
 */
export default function QuickDuelMat(props: QuickDuelMatProps) {
  const [start, setStart] = useState(props.start);
  return <OneBoutGate asks={start !== "resume"} onTakeOver={() => setStart("resume")} onBack={props.onExit}>
    <QuickDuelMatBody {...props} start={start} />
  </OneBoutGate>;
}

/** Where "Hand it to Auto and go" takes the player: the mode's home when it has one (Story Mode, the Ladder), else Home. */
function goToModeHome(kind: string | undefined) {
  const returnTo = eventReturn(kind);
  if (returnTo) window.location.hash = returnTo.hash;
  else navigate({ page: "home" });
}

/** Starts (or resumes) a Quick Duel session and keeps its save up to date. */
function QuickDuelMatBody({ start, startKey, rulesVersion, table, difficulty, onExit, ...props }: QuickDuelMatProps) {
  // Take over from the start swaps in the same match from the first bell; the table remounts with it.
  const [restarts, setRestarts] = useState(0);
  const unattended = useRef(false);
  const toast = usePaperToast();
  const [opening] = useState(() => openingSession(start, { rulesVersion, table, difficulty }));
  const [session, setSession] = useState<EngineSession | null>(opening.session);
  const live = useRef(session);
  live.current = session;
  // Leaving by "Keep it for later" or "Abandon" decides the match's fate; any other way out with Auto on hands it over.
  const decided = useRef(false);
  // How the bout reaches the pop-up when the mat goes: by the Leave sheet, or any other way out (Back, another page).
  const leaving = useRef<LiveOrigin>("back");
  // The pop-up's session is the mat's now.
  useEffect(() => { liveBout().clearReleased(); }, []);
  // Leaving the mat with Auto holding the seat (another page, the Index, the Leave sheet): the bout plays on in the
  // pop-up on the page you went to (docs/auto-battle-reel-plan.md §3.1). Checked a moment after unmount, so a
  // development remount is not a leave, and the mat's own Auto timers are gone before the pop-up paces the session.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.setTimeout(() => { if (!mounted.current && !decided.current) handOffIfOnAuto(live.current, leaving.current); }, 0);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (current: EngineSession) => {
    try {
      if (current.over) saveStorage.removeItem(ENGINE_DUEL_STORAGE_KEY);
      else saveStorage.setItem(ENGINE_DUEL_STORAGE_KEY, JSON.stringify(unattended.current ? markUnattended(current.save()) : current.save()));
    } catch { /* storage full or blocked: the duel continues unsaved */ }
  };
  useEffect(() => {
    if (!session && opening.retired) return;
    if (!session) { clearSaved(); onExit(); return; }
    // A new duel is saved before its first move, so a reload during the face-off resumes it (a launched special
    // match, such as a Story Mode bout, would otherwise be lost: its launch request is taken on arrival).
    if (start !== "resume") save(session);
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!session && opening.retired) {
    const { kept } = opening.retired;
    return <main className="page-shell shell retired-match-page">
      <RetiredMatchNotice action={kept ? { label: "Remove", onClick: () => { clearSaved(); onExit(); }, ariaLabel: "Remove this saved match" } : { label: "Back", onClick: onExit }} />
    </main>;
  }
  if (!session) return null;
  /**
   * Auto holds every seat its person owns: the bout moves to the pop-up and plays on. If the pop-up cannot take it (it
   * is already playing another), mark the save unattended, then finish and file it now (decision 249).
   */
  function handOffIfOnAuto(current: EngineSession | null, origin: LiveOrigin) {
    if (!current || current.over || !current.allOnAuto()) return;
    if (liveBout().adopt(current, origin)) return;
    unattended.current = true;
    save(current);
    finishSavedDuel(undefined, (finished) => fileFinishedMatch(finished, matFilingDeps()), { rulesVersion });
  }
  const restartBout = () => {
    const next = session.restart();
    unattended.current = false;
    save(next);
    setSession(next);
    setRestarts((count) => count + 1);
    toast({ kind: "note", eyebrow: "Take over", title: AUTO_WORDS.restarted, message: "Same fighters, same shuffle, same Market. You have the seat.", duration: 3600 });
  };
  const markUnattendedNow = (flag: boolean) => { unattended.current = flag; save(session); };
  const leave = (fate: "hand-off" | "keep" | "abandon") => {
    // Handing it to Auto leaves the match's fate to the pop-up: the mat's unmount moves it there (above).
    if (fate === "hand-off") { leaving.current = "leave"; goToModeHome(session.setup.event?.kind); return; }
    decided.current = true;
    if (fate === "keep") { save(session); navigate({ page: "home" }); return; }
    clearSaved();
    onExit();
  };
  return <QuickDuelTable {...props} key={restarts} session={session} sessionKey={startKey + restarts} onSave={save} onExit={() => leave("abandon")}
    onRestartBout={restartBout} onUnattended={markUnattendedNow} onHandOff={() => leave("hand-off")} onKeep={() => leave("keep")}
    finishedAway={restarts === 0 && opening.finishedAway} restarted={restarts > 0} returned={restarts === 0 ? opening.returned : undefined} arrivedFinished={restarts === 0 && opening.arrivedFinished} />;
}

/** How long the mat holds a promotion (the BELT UP! moment) before the Ascend desk returns. */
const PROMOTION_CEREMONY_MS = 1900;
const IMPACT_WORDS = [
  { min: 7, scale: 1.55, words: ["HIYAH!!", "KA-BLAM!", "OVERTIME!"] },
  { min: 5, scale: 1.32, words: ["WHAM!", "KRAK!", "STAMPED!"] },
  { min: 3, scale: 1.14, words: ["POW!", "THWAP!", "FILED!"] },
  { min: 1, scale: 1, words: ["BONK!", "BOP!", "TAP!"] },
];

/** How long the mat holds the match's last strike before the result's K.O. beat: long enough to see it land. */
const FINAL_HIT_MS = 900;
const FINAL_HIT_STILL_MS = 400;

/** The mat's heading for screen readers (focus lands here after a bout is started over). */
const matHeading = (kind: string | undefined, round: number) => `${eventLabel(kind) ?? "Quick Duel"} mat, round ${round}`;

/** The engine-driven game mat. Exported for the experimental status-effects feature, which hosts it with the arena rule variant. */
export function QuickDuelTable({ session, sessionKey, agentName, guided, motion, onSave, onExit, onRematch, seatOverlay, seatDecor: hostDecor, nudge, sprites, viewSeat = 0, opponentTitle, friendly, autoChoice, resultless, briefing: hostBriefing, onRestartBout, onUnattended, onHandOff, onKeep, finishedAway, restarted, returned, arrivedFinished = false }: TableProps) {
  usePreloadInspector();
  // A mode's run context (a Story Mode run strip) rides on the match's event, so it survives a reload mid-bout.
  const eventContext = session.setup.event?.context;
  const briefing = hostBriefing ?? (eventContext ? <EventContextStrip context={eventContext} /> : undefined);
  const game = session.game;
  const HUMAN = viewSeat;
  // A Free-for-All has several opponents: the big panel shows whoever is attacking you, else the fighter you target.
  const crowd = game.players.length > 2;
  const [targetPick, setTargetPick] = useState<number | null>(null);
  const living = (seat: number) => seat !== viewSeat && !game.players[seat].eliminated && game.players[seat].hp > 0;
  const declared = (game as EngineGame & { declaredAttack?: { playerId: number } | null }).declaredAttack;
  const targetSeat = targetPick !== null && living(targetPick) ? targetPick : game.players.findIndex((_, seat) => living(seat));
  const COMPUTER = !crowd ? 1 - viewSeat : declared && declared.playerId !== viewSeat && game.pendingChoice?.playerId === viewSeat ? declared.playerId : Math.max(0, targetSeat === -1 ? (viewSeat === 0 ? 1 : 0) : targetSeat);
  // With the Status effects experiment on, fighters wear their statuses the way the experimental status-effects feature shows them.
  const statusDecor = (game as EngineGame & { statusEffectsEnabled?: boolean }).statusEffectsEnabled
    ? (seat: EngineSeat) => arenaCardDecor((seat as EngineSeat & { arena?: ArenaSeatState }).arena, arenaMomentsFor(game, seat.id), seat.id === HUMAN ? "right" : "left")
    : undefined;
  const seatDecor = hostDecor ?? statusDecor;
  if (import.meta.env.DEV) (window as unknown as { __ddbSession?: EngineSession }).__ddbSession = session;
  const [tick, setTick] = useState(0);
  const rerender = () => setTick((value) => value + 1);
  useEffect(() => { if (nudge) rerender(); }, [nudge]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deskView, setDeskView] = useState<DeskView | null>(null);
  const [inspected, setInspected] = useState<MatCard | null>(null);
  // The inspected card's Technique Breakdown: the program this session's engine runs for it, the one the Card Library shows.
  const inspectedEntry = inspected ? sessionProgramEntry(game as unknown as ProgramSource, inspected) : undefined;
  const inspectedProgram = inspectedEntry ? { effectEntry: inspectedEntry, effectRevision: PROGRAM_REVISION, effectSource: PROGRAM_SOURCE } : {};
  const [logOpen, setLogOpen] = useState(false);
  const moreMenu = useRef<HTMLDetailsElement>(null);
  /** Picking from "More" folds the menu away (left open, it covers Market and Leave the mat) and leaves focus on "More",
   * so a dialog opened from it hands focus back there. */
  const fromMoreMenu = (run: () => void) => () => {
    const menu = moreMenu.current;
    if (menu) { menu.open = false; menu.querySelector("summary")?.focus({ preventScroll: true }); }
    run();
  };
  const [loadoutSeat, setLoadoutSeat] = useState<number | null>(null);
  /** The seat whose Known Combos sheet is open (from the Combos chip). */
  const [combosSeat, setCombosSeat] = useState<number | null>(null);
  const [equipChoices, setEquipChoices] = useState<EngineAction[] | null>(null);
  const equipSheet = useRef<HTMLElement>(null);
  useSheetTabTrap(equipSheet, Boolean(equipChoices));
  // A quiet Breakthrough offer's sheet, opened from its chip (or at once, for a player who asked for that in Settings).
  const [offerOpen, setOfferOpen] = useState(false);
  const [vfx, setVfx] = useState<Vfx | null>(null);
  const [sceneReveal, setSceneReveal] = useState<{ key: number; card: MatCard; previous: string | null; opening: boolean } | null>(null);
  const shellRef = useRef<HTMLElement>(null);
  const vfxSerial = useRef(0);
  const vfxTimer = useRef<number | undefined>(undefined);
  /** When the moment on screen (a hit, a block, a K.O.) has played out; the computer waits for it before moving again. */
  const beatUntil = useRef(0);
  const seenEvents = useRef(game.events.length);
  const seenLocation = useRef<string | null>(null);
  const reducedMotion = cardMotionDisabled(motion);
  const toast = usePaperToast();
  // Durability (a house rule): which price the Market charges, the mat stamp, and break notices.
  const wearTable = wearTableOf(game.definition);
  const layout = usePhoneMat();
  const phone = layout.phone;
  const sound = useFoleySettings();
  const cosmetics = useEquipped();
  const wornTitle = titleName(cosmetics, economy.trackPosition(careerStore.get().state));
  // The Face-off plays once, before the first bell of a new two-fighter match (not on a resumed save).
  // The K.O. Comic Strip plays once when a match ends on a knockout, before the result and payroll.
  const story = useMemo(() => game.winner !== null ? koStory(game) : null, [game.winner !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  // The match's last moment (the K.O. hit) plays out on the mat before the comic, result and payroll take over.
  const [lastBeatDone, setLastBeatDone] = useState(false);
  const [awayCard, setAwayCard] = useState(Boolean(finishedAway));
  const [watching, setWatching] = useState<SavedSession | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const settled = game.winner !== null && lastBeatDone && !awayCard;
  // "See the result" on the finished card showed how the bout ended: the result skips its K.O. beat.
  const [sawEnding, setSawEnding] = useState(arrivedFinished);
  // Story chapters skip the face-off: their own scenes already introduced the fight (campaign scripts take precedence).
  const [facingOff, setFacingOff] = useState(() => game.players.length === 2 && session.decisions.length === 0 && game.round === 1 && game.winner === null && session.setup.event?.kind !== "story");
  // A Care Package (an assist house rule) is opened after the face-off, before the first bell of a new match.
  const [packOpen, setPackOpen] = useState(() => session.decisions.length === 0 && game.round === 1 && game.winner === null && carePackageOf(game, HUMAN).length > 0);
  const assisted = carePackageOn(game.definition);
  // LD-02: at most one line from a fighter during the match; it never pauses play.
  const cue = useMatchCue({ matchId: matchIdFor(session.setup), mode: banterMode(session.setup.event), game, paused: facingOff || game.winner !== null || Boolean(session.setup.position) });
  // The finished match as setup + decisions, taken once, for the Incident Report and the replay archive.
  const finished = useMemo(() => game.winner !== null ? session.save() : null, [game.winner !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  // The match is filed the moment it ends (app/result/match-filing.ts), not when its payroll opens: the career receipt with its
  // Auto split, the Forge ledger, the noted bout a mode's home files (Story Mode), Personnel, the Daily Bout score and
  // the special match's own filing. The duel's save is cleared at that same moment, so a reload or a closed tab during
  // the K.O. beat or comic loses nothing. The verdicts and the payroll show what was filed. Friendlies file nothing.
  const [filed, setFiled] = useState<FiledMatch | null>(null);
  useEffect(() => {
    if (!finished || friendly) return;
    setFiled(fileFinishedMatch(session, matFilingDeps(), { pays: !resultless }));
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  const commentaryOn = commentaryEnabled.use();
  const [commentary, setCommentary] = useState<CommentaryLine[]>([]);

  const human = game.players[HUMAN];
  const computer = game.players[COMPUTER];
  const belts = game.definition.progression.belts;
  const over = game.winner !== null;
  const phase = matPhase(game, HUMAN);
  // While Auto plays the seat (app/mat/auto-battle-ui.tsx), nothing on the mat is the player's to answer or play.
  const autoOn = Boolean(autoStyleOf(session, HUMAN));
  const pending = !autoOn && game.pendingChoice?.playerId === HUMAN ? game.pendingChoice : null;
  const handChoice = pending && HAND_WINDOWS.includes(pending.kind) ? pending : null;
  const dialogChoice = pending && !handChoice ? pending : null;
  const legal = autoOn ? [] : session.legalFor(HUMAN);
  const pass = legal.find((action) => action.type === "pass");
  const selected = selectedId ? human.hand.find((card) => card.instanceId === selectedId) ?? null : null;
  const exchange = useMemo(() => latestExchange(game), [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const log = useMemo(() => fightLog(game, HUMAN), [tick, HUMAN]); // eslint-disable-line react-hooks/exhaustive-deps
  const incoming = incomingAttack(game, HUMAN);

  const afterMove = () => { onSave(session); rerender(); };
  const auto = useAutoSeat({
    session, seat: HUMAN, tick, paused: facingOff || packOpen || Boolean(sceneReveal), still: reducedMotion, player: careerStore.get().state?.profileId ?? "",
    beatLeft: () => beatUntil.current - performance.now(), gap: reducedMotion ? 0 : BEAT_GAP_MS, afterMove, root: shellRef,
    restart: friendly ? undefined : onRestartBout, onUnattended, onHandOff, finishedAway, returned,
    replay: () => EngineSession.restore({ ...session.save(), decisions: [] }),
  });
  // While a mat is on screen the live bout pop-up stands aside (docs/auto-battle-reel-plan.md §3.5).
  useEffect(() => {
    const bout = liveBout();
    bout.matShown(true);
    return () => bout.matShown(false);
  }, []);
  useEffect(() => { if (auto.finished) setAwayCard(true); }, [auto.finished]);
  // A save left to Auto opens here finished: Auto plays it to its end at once and the card waits (§3.7).
  useEffect(() => {
    if (!finishedAway || session.over) return;
    try { session.runToEnd(); } catch (error) { softFailure("finished-away-run-to-end", error); /* an engine fault: the bout stays open on Auto, and the player can take over */ }
    afterMove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Take over from the start: once the first bell's face-off is over, focus goes to the mat's heading (§3.11).
  // The opening scene's reveal hands focus back to its chip when it closes, so the heading waits for it too.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingFocused = useRef(false);
  useEffect(() => {
    if (!restarted || headingFocused.current || facingOff || packOpen || sceneReveal) return;
    const timer = window.setTimeout(() => { headingFocused.current = true; headingRef.current?.focus(); }, 120);
    return () => window.clearTimeout(timer);
  }, [restarted, facingOff, packOpen, sceneReveal]);
  /** "Leave the mat": with the match still on and a save to keep, ask first (hand it to Auto, keep it, abandon). */
  const requestLeave = () => { if (onKeep && !over) setLeaveOpen(true); else onExit(); };
  useEffect(() => { if (autoOn) setSelectedId(null); }, [autoOn]);
  // Free-for-All: the fighter you target is also the one your untargeted effects name (the engine's recorded
  // "set-target" decision), so the pick is told to the engine before each of your own moves. An engine without that
  // decision refuses it and nothing changes.
  const aim = () => {
    const me = game.players[HUMAN];
    if (crowd && game.activePlayer === HUMAN && !game.pendingChoice && game.winner === null && me.targetId !== COMPUTER) session.act({ type: "set-target", playerId: HUMAN, targetId: COMPUTER });
  };
  const act = (action: EngineAction) => { if (action.playerId === HUMAN) aim(); if (session.act(crowd && action.type === "play-attack" ? { ...action, targetId: COMPUTER } : action)) { setSelectedId(null); afterMove(); } };
  // A promotion is a moment: the desk steps aside so the mat's promotion (and the fighter's Belt Up pose) is seen,
  // then the desk returns to the step you promoted from, where a receipt shows what the new Belt gave you, so the
  // rest of Ascend (and any Focus the Belt granted) is still spent without starting the review over. A question the
  // promotion asked (its Combo draft sheet) is answered first: the desk waits behind it, so only one sheet is ever open.
  const ceremony = useRef<number | undefined>(undefined);
  const deskAfterChoice = useRef<DeskView | null>(null);
  useEffect(() => () => window.clearTimeout(ceremony.current), []);
  const returnToDesk = (view: DeskView) => {
    if (session.game.phase !== "Ascend" || session.game.activePlayer !== HUMAN || session.game.winner !== null) return;
    if (session.game.pendingChoice?.playerId === HUMAN) { deskAfterChoice.current = view; return; }
    setDeskView((current) => current ?? view);
  };
  const deskAct = (action: EngineAction) => {
    const returnTo = deskView ?? "belt";
    act(action);
    if (action.type !== "promote") return;
    setDeskView(null);
    window.clearTimeout(ceremony.current);
    ceremony.current = window.setTimeout(() => returnToDesk(returnTo), reducedMotion ? 400 : PROMOTION_CEREMONY_MS);
  };
  const choose = (optionId: string) => { if (session.choose(optionId)) { setSelectedId(null); afterMove(); } };

  // Hide has exactly one legal action; take it for the player.
  useEffect(() => {
    const hide = legal.find((action) => action.type === "hide");
    if (hide && !pending) act(hide);
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The desk a promotion stepped away from comes back once its draft sheet is answered.
  useEffect(() => {
    const view = deskAfterChoice.current;
    if (pending || !view) return;
    deskAfterChoice.current = null;
    returnToDesk(view);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new Breakthrough offer stays a quiet chip unless the player asked (Settings) to see Combo offers at once.
  const offerOpenAtOnce = comboOffersOpenAtOnce.use();
  const shownOffer = useRef<string | null>(null);
  const standingOfferId = standingOfferSheet(game, legal)?.offers[0]?.instanceId ?? null;
  useEffect(() => {
    if (!standingOfferId || shownOffer.current === standingOfferId) return;
    shownOffer.current = standingOfferId;
    if (offerOpenAtOnce) setOfferOpen(true);
  }, [standingOfferId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The Ascend desk opens on its own when the player's Ascend begins.
  useEffect(() => {
    // Open on the Belt step when a promotion is already available, otherwise on the Market.
    // Always open on the Market (step 1): a ready promotion shows as a banner there, so shopping is never skipped.
    if (phase === "player-ascend" && game.phase === "Ascend" && !autoOn) setDeskView((current) => current ?? "market");
    if (phase !== "player-ascend" || autoOn) setDeskView(null);
  }, [phase, game.phase, autoOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Combat, promotion and scene-change effects, read from the engine's event log.
  useEffect(() => {
    const firstIndex = seenEvents.current;
    const fresh = game.events.slice(firstIndex);
    seenEvents.current = game.events.length;
    playFoleyCues(foleyCuesFor(fresh, HUMAN));
    const broken = brokenItems(fresh).map((broke) => `${broke.player === HUMAN ? "Your" : `${game.players[broke.player]?.character.name ?? "The opponent"}'s`} ${findCardName(game, broke.card)}`);
    if (broken.length) toast({ kind: "warning", eyebrow: "Durability", title: "Snap!", message: `${broken.join(" and ")} ${broken.length === 1 ? "breaks and goes" : "break and go"} to Scrap.`, duration: 4200 });
    if (commentaryEnabled.get()) {
      const calls = commentaryFor(fresh, firstIndex, { fighter: (seat) => typeof seat === "number" ? game.players[seat]?.character.name ?? "A fighter" : "A fighter", card: (id) => typeof id === "string" ? findCardName(game, id) : "a card", hp: (seat) => typeof seat === "number" ? game.players[seat]?.hp ?? 0 : 0 });
      if (calls.length) setCommentary((current) => [...current, ...calls].slice(-80));
    }
    const next = vfxFor(fresh, game, belts, HUMAN);
    if (!next) return;
    const id = ++vfxSerial.current;
    const full = Math.max(beatLength({ kinds: [next.human, next.computer], damage: next.impact?.damage, cue: true }, reducedMotion), next.promotion && !reducedMotion ? PROMOTION_CEREMONY_MS : 0);
    // At 2x and 4x the beats Auto watches play faster too (docs/auto-battle-plan.md §3.6).
    const ms = autoOn ? beatAtSpeed(full, auto.speed) : full;
    beatUntil.current = performance.now() + ms;
    setVfx({ id, ms, ...next });
    // The clear-up timer outlives later ticks: a move that brings no new effect must not leave this one up for good.
    window.clearTimeout(vfxTimer.current);
    vfxTimer.current = window.setTimeout(() => setVfx((current) => current?.id === id ? null : current), ms);
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(vfxTimer.current), []);
  useEffect(() => {
    if (!over) { setLastBeatDone(false); return; }
    // The last strike is seen to land (wind-up, then impact), not played out in full: the K.O. beat retells the
    // knockout next, so anything longer is dead mat (mobile audit modes-12).
    const left = Math.max(0, beatUntil.current - performance.now());
    const timer = window.setTimeout(() => setLastBeatDone(true), Math.min(left, reducedMotion ? FINAL_HIT_STILL_MS : FINAL_HIT_MS));
    return () => window.clearTimeout(timer);
  }, [over]);

  // The computer seat (and automatic Honor) moves one visible beat at a time, and never before the moment on screen
  // has played out: a hit, block or K.O. is seen whole, then a short rest, then the next move.
  // (After the effects reader below, so a beat that just started is already counted.)
  useEffect(() => {
    const wait = Math.max(reducedMotion ? 150 : 650, beatUntil.current - performance.now() + (reducedMotion ? 0 : BEAT_GAP_MS));
    // A friend who is not at this device may have left standing orders for their defense windows.
    const standing = !over && game.pendingChoice && game.pendingChoice.playerId !== HUMAN && autoChoice ? autoChoice(game, game.pendingChoice) : null;
    if (standing) {
      const timer = window.setTimeout(() => { session.choose(standing); afterMove(); }, wait);
      return () => window.clearTimeout(timer);
    }
    // While Auto holds the seat it paces both seats itself (useAutoSeat).
    if (over || facingOff || packOpen || autoOn || session.humanToAct()) return;
    const timer = window.setTimeout(() => { session.stepBots(); afterMove(); }, wait);
    return () => window.clearTimeout(timer);
  }, [tick, over, facingOff, packOpen, autoOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // The fight log with Auto's plays marked, once the seat has changed hands.
  const autoLog = useMemo(() => logOpen && auto.switches.length ? autoFightLog(fightLogEntries(game, HUMAN), auto.switches, HUMAN) : null, [logOpen, tick, auto.switches, HUMAN]); // eslint-disable-line react-hooks/exhaustive-deps

  // The opening Location and every scene change take the stage once.
  useEffect(() => {
    const location = game.currentLocation as MatCard | null;
    if (!location || over || seenLocation.current === location.catalogId) return;
    const previous = seenLocation.current;
    seenLocation.current = location.catalogId;
    // While Auto plays, a scene change is not a stop: the scene chip and the fight log carry it.
    if (autoOn) return;
    setSceneReveal({ key: Date.now(), card: location, previous: previous ? tableCardName(game as unknown as CardNameSource, previous) : null, opening: previous === null });
  }, [tick, over]); // eslint-disable-line react-hooks/exhaustive-deps

  useCardMotion(shellRef, { deck: ids(human.deck), hand: ids(human.hand), discard: ids(human.discard), playArea: ids(human.played), market: ids(game.market) }, motion, sessionKey);

  const handCardEnabled = (card: EngineCard) => handChoice ? handChoice.options.some((option) => option.id === card.instanceId) : !dialogChoice && Boolean(primaryAction(legal, card));
  /** Uses a hand card: answers the open window, or takes its primary legal action. */
  const commitHandCard = (card: EngineCard) => {
    if (!handCardEnabled(card)) return;
    if (handChoice) { choose(card.instanceId!); return; }
    const action = primaryAction(legal, card);
    if (!action) return;
    const variants = legal.filter((candidate) => candidate.type === action.type && candidate.cardId === card.instanceId);
    // Equipping over a full set of Hands discards Weapons; always ask first (owner decision 17).
    if (variants.length > 1 || variants.some((candidate) => candidate.replaceCardIds?.length)) { setEquipChoices(variants); return; }
    // An Any-zone Attack asks for its zone next; keep its per-zone preview for that dialog.
    zonePreview.current = previews.byCard[card.instanceId!]?.zones ?? null;
    act(action);
  };
  const zonePreview = useRef<PreviewLine["zones"] | null>(null);
  /** A press on a hand card. The first press stands the card up so its text and preview can be read, playable or not; a second press uses it. */
  const pressHandCard = (card: EngineCard) => {
    if (selectedId !== card.instanceId) { setSelectedId(card.instanceId!); return; }
    if (handCardEnabled(card)) commitHandCard(card);
    else setSelectedId(null);
  };
  const currentLocation = game.currentLocation as MatCard | null;
  // A Story Mode World Change may have changed this place (framework §1.3): its variant backdrop, and a taped note.
  const worldVariant = locationVariant(currentLocation, currentWorldVariant);
  const stageBackdropUrl = phone ? undefined : locationBackdropUrl(currentLocation, currentWorldVariant);
  const illustratedStage = !phone && hasLocationBackdrop(currentLocation);
  const coach = coachLine(game, phase, legal, selected, handChoice);
  // Live damage previews: what each playable Attack would do to the opponent, or each answer to you.
  // Computed by the engine on a private copy of the game; nothing here decides a rule.
  const previews = useMemo(() => livePreviews(game, HUMAN, computer.id), [tick, HUMAN]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedPreview = selected?.instanceId ? previews.byCard[selected.instanceId] ?? null : null;

  // The hand rests tucked low. A Defense or Reaction window raises it; so does a selected card.
  const [handOpen, setHandOpen] = useState(false);
  const answering = Boolean(handChoice);
  useEffect(() => setHandOpen(answering), [answering]);
  const handRaised = !over && (handOpen || Boolean(selected));
  // Phones: the hand is a fixed tray over the page, so bring the clash, its preview and the readout into view above it
  // when a strike arrives or a card is picked. Instant under reduced motion.
  useEffect(() => {
    if (!(answering || selectedId) || !window.matchMedia("(max-width: 760px)").matches) return;
    shellRef.current?.querySelector(".combat-stage > .impact-readout")?.scrollIntoView({ block: "nearest", behavior: reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [answering, selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Resting a mouse over the hand raises it like "Show hand"; leaving tucks it again after a beat so the gaps between cards do not flicker.
  const hoverTimer = useRef<number | undefined>(undefined);
  const hoverHand = (inside: boolean) => {
    window.clearTimeout(hoverTimer.current);
    if (inside) setHandOpen(true);
    else hoverTimer.current = window.setTimeout(() => setHandOpen(answering), 260);
  };
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  const toggleHand = () => { if (handRaised) setSelectedId(null); setHandOpen(!handRaised); };
  const offerSheet = standingOfferSheet(game, legal);
  const offerSheetOpen = offerOpen && offerSheet !== null;
  const modalOpen = Boolean(deskView || dialogChoice || equipChoices || inspected || logOpen || leaveOpen || offerSheetOpen);
  useEffect(() => {
    if (modalOpen || (!selectedId && !handOpen)) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (selectedId) setSelectedId(null);
      else setHandOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, selectedId, handOpen]);

  // Orientation Day: the first-match spotlight tour (app/learn/tour) on the real match. It only points and waits; skipping it
  // files Orientation Day like "I know the drill", and the match carries on. Never at a table another person shares.
  const orienting = session.setup.event?.kind === "orientation" && !friendly && session.setup.humanSeats.length === 1;
  const tour = useTour({
    tour: FIRST_MATCH_TOUR, active: orienting, done: over,
    facts: orienting ? matTourFacts(game, HUMAN, { standingCardId: selectedId, deskOpen: Boolean(deskView) }) : null,
    onEnd: (status) => { if (status === "skipped") skipOrientation(); },
  });
  const touring = tour.view.status === "running" || tour.view.status === "outro";
  const tourStep = tour.view.status === "running" && !tour.view.step.waiting ? tour.view.step : null;
  // A step that lights a hand card raises the hand so the card is in reach.
  useEffect(() => { if (tourStep?.targets.some((target) => target.tour === "hand-card")) setHandOpen(true); }, [tourStep?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedUse = selected && handCardEnabled(selected) ? selected : null;
  const dockState = { game, phase, human, legal, selected, selectedUse, handChoice, takeTheHit: previews.takeTheHit, act, choose, deskAct, commit: commitHandCard, deselect: () => setSelectedId(null), openDesk: (view: "market" | "belt") => setDeskView((current) => current ?? view), stripeHeal: () => stripeStatus(game, human, true).healHp, findCard: (id: string) => findInstance(game, id), openOffer: () => setOfferOpen(true) };
  const buttons = dockButtons(dockState);
  const extras = dockExtras(dockState);
  /** The Ascend desk as the phone shows it; the Combo and Belt steps are the table's own stations. */
  const phoneDeskProps = (view: DeskView): PhoneDeskProps => {
    const promote = phase === "player-ascend" ? legal.find((action) => action.type === "promote") : undefined;
    const recover = phase === "player-ascend" ? legal.find((action) => action.type === "recover-training-stripe") : undefined;
    const req = beltRequirements(game, human);
    const live = game.activePlayer === HUMAN && game.phase === "Ascend";
    return {
      view, stations: ASCEND_STATIONS, live, focus: human.focus,
      market: game.market.map((card) => ({ card, price: game.purchaseCost(human, card), buy: legal.find((action) => action.type === "purchase" && action.cardId === card.instanceId) ?? null })),
      belt: <BeltCheck game={game} seat={human} req={req} live={live} promote={promote} recover={recover} onAct={deskAct} />,
      beltNote: req.ready ? "promote now" : recover ? "heal ready" : "requirements",
      promote: promote && req.next ? { label: `Promote to ${req.next.name} Belt →`, open: () => setDeskView("belt") } : null,
      onView: setDeskView, onBuy: deskAct, onInspect: setInspected,
      onFinish: pass && phase === "player-ascend" ? () => { setDeskView(null); act(pass); } : null,
      onClose: () => setDeskView(null),
    };
  };
  const phoneProps: PhoneMatProps = {
    briefing,
    telegraph: computer.isBoss && !over ? <BossTelegraphStrip game={game} tick={tick} still={reducedMotion} /> : null,
    game, me: human, them: computer, phase, over, still: reducedMotion,
    names: { me: agentName, meKicker: friendly ? undefined : wornTitle !== "Field Agent" ? wornTitle : undefined, them: computer.isBoss ? "Boss" : opponentTitle ?? (crowd ? "Target" : "Computer"), themKicker: opponentTitle ? "Opponent" : undefined },
    crowd: { on: crowd, attacker: declared && declared.playerId !== HUMAN ? declared.playerId : null, target: setTargetPick },
    hand: { cards: human.hand, selectedId, select: setSelectedId, enabled: handCardEnabled, hint: (card) => handChoice ? answerHint(handChoice) : actionHint(primaryAction(legal, card)), preview: (card) => card.instanceId && handCardEnabled(card) ? previews.byCard[card.instanceId] ?? null : null, play: commitHandCard, answering: handChoice?.kind ?? null, heading: handHeading(game, phase, handChoice, human) },
    dock: { status: dockLabel(game, phase, selected, handChoice, HUMAN), buttons, extras, tags: legal.filter((action) => action.type === "tag").map((action) => ({ action, name: (human.roster?.[action.fighterIndex ?? 0]?.character as MatCard | undefined)?.name ?? "Teammate" })), tag: act },
    arena: { incoming, exchange, latest: log[0] ?? null, coach: guided ? coach : null, takeTheHit: previews.takeTheHit, thinking: phase === "ai-ready" && !over ? (game.pendingChoice ? "Computer is deciding" : "Clipboard thinking") : null, vfx, location: currentLocation },
    open: { inspect: setInspected, loadout: setLoadoutSeat, combos: setCombosSeat, desk: setDeskView, log: () => setLogOpen(true), exit: requestLeave, tableLayout: () => layout.setLayout("table") },
    sound: { on: sound.enabled, toggle: () => setFoleySettings({ enabled: !sound.enabled }) },
    auto,
  };
  const pill = !over && <nav className={`qd-action-pill pill-${phase}`} aria-label="Next legal action">
    <dl className="qd-hand-counters" aria-label="Hand counters"><div><dt>Deck</dt><dd>{human.deck.length}</dd><DeckRiffle events={game.events} seat={HUMAN} still={reducedMotion} /></div><div><dt>Discard</dt><dd>{human.discard.length}</dd></div><div><dt>Attacks</dt><dd>{human.attackCount ?? 0}</dd></div><div><dt>Practice</dt><dd>{human.practiceUsed ? "Used" : "Ready"}</dd></div><div className="is-focus"><dt>Focus</dt><dd>{human.focus}</dd></div></dl>
    <p className="qd-action-pill-status"><span>{PHASE_WORD[phase]}</span><b>{dockLabel(game, phase, selected, handChoice, HUMAN)}</b></p>
    <div className="qd-action-pill-buttons">{buttons.map((button) => <DockButton key={button.id} button={button} prefix="qd-pill" />)}</div>
    {extras.answers.length > 0 && <div className="qd-action-pill-extras" aria-label="Equipment and Combos you can use now">{extras.answers.map((extra) => <button type="button" onClick={extra.run} key={extra.id} title={extra.title}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
    {extras.exhausts.length > 0 && <div className="qd-action-pill-extras" aria-label="Available Equipment actions">{extras.exhausts.map((extra) => <button type="button" onClick={extra.run} key={extra.id} title={extra.title}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
    {extras.combos.length > 0 && <div className="qd-action-pill-extras" aria-label="Learned Combos you can use now">{extras.combos.map((extra) => <button type="button" className="is-combo" onClick={extra.run} key={extra.id} title={extra.title} aria-label={`Use Combo: ${extra.label}. ${extra.kicker}. ${extra.title ?? ""}`}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
    {extras.offers.length > 0 && <div className="qd-action-pill-extras" aria-label="Combo offer waiting">{extras.offers.map((extra) => <OfferChip key={extra.id} chip={extra} />)}</div>}
    {extras.scene.length > 0 && <div className="qd-action-pill-extras" aria-label="Location action">{extras.scene.map((extra) => <button type="button" className="is-scene" onClick={extra.run} key={extra.id} title={extra.title} aria-label={`Use the scene: ${extra.label}. ${extra.title ?? ""}`}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
  </nav>;

  return <SeatContext.Provider value={{ me: HUMAN, them: COMPUTER }}><WearTableContext.Provider value={wearTable}><main ref={shellRef} className={`playtest-shell playtest-shell--live playtest-shell--engine mat-v3 location-${locationTheme(currentLocation)} motion-${motion}${guided ? " playtest-shell--guided" : ""}${over ? " playtest-shell--finished" : ""}${vfx?.screen === "impact" ? ` ddb-vfx-screen-impact ddb-vfx-screen-v${vfx.id % 5}` : ""}${vfx?.screen === "scene" ? " ddb-vfx-scene" : ""}${phone ? " phone-shell" : " shell"}`}><ShellHold reason="match" />
    {cue && !over && <MatchCue key={cue.id} said={cue} name={game.players.find((seat) => seat.character.catalogId === cue.speakerId)?.character.name ?? ""} side={game.players[HUMAN]?.character.catalogId === cue.speakerId ? "player" : "ai"} still={reducedMotion} />}
    {facingOff && <FaceOff left={human} right={computer} matchId={matchIdFor(session.setup)} mode={banterMode(session.setup.event)} still={reducedMotion} onDone={() => setFacingOff(false)} />}
    {packOpen && !facingOff && <CarePackageReveal game={game} seat={HUMAN} still={reducedMotion} onDone={() => setPackOpen(false)} />}
    {sceneReveal && !over && !facingOff && !packOpen && <SceneReveal key={sceneReveal.key} card={sceneReveal.card} art={artistUrl(sceneReveal.card)} previousName={sceneReveal.previous} round={game.round} opening={sceneReveal.opening} targetSelector=".phone-shell .pm-location, .playtest-shell--live .combat-stage-heading > button" reducedMotion={reducedMotion} onDone={() => setSceneReveal(null)} />}
    {vfx && <><div className="playtest-vfx-layer" aria-hidden="true"><div className={`playtest-vfx-cue playtest-vfx-cue--combat playtest-vfx-cue--${vfx.tone}${vfx.accent ? ` arena-cue arena-cue--${vfx.accent}` : ""}`} style={{ "--cue-scale": vfx.cueScale ?? 1, "--beat-ms": `${vfx.ms ?? 1100}ms` } as CSSProperties} key={vfx.id}><strong>{vfx.cue}</strong><small>{vfx.announcement}</small></div>{vfx.promotion && <div className={`playtest-belt-promotion playtest-belt-promotion--${vfx.promotion.side === "human" ? "player" : "ai"}`} key={`promotion-${vfx.id}`}><span>{vfx.promotion.side === "human" ? "CERTIFICATION APPROVED" : "OPPONENT FILING"}</span><strong>{vfx.promotion.belt} BELT</strong><small>{vfx.promotion.previous} → {vfx.promotion.belt}</small></div>}</div><div className="playtest-vfx-announcer" role="status" aria-live="polite">{vfx.announcement}</div></>}

    <h1 ref={headingRef} className="sr-only" tabIndex={-1}>{matHeading(session.setup.event?.kind, game.round)}</h1>
    <ShuffleAnnouncer events={game.events} human={HUMAN} name={(seat) => game.players[seat]?.character.name ?? "The opponent"} />
    <AutoSeatLayer auto={auto} variant={phone ? "phone" : "desk"} />
    {onKeep && <LeaveMatSheet open={leaveOpen} variant={phone ? "phone" : "desk"} auto={auto} onKeep={() => { setLeaveOpen(false); onKeep(); }} onAbandon={() => { setLeaveOpen(false); onExit(); }} onClose={() => setLeaveOpen(false)} />}
    {awayCard && auto.finished && over && <AutoFinishedCard facts={finishedFacts(game, HUMAN, filed?.payroll)} placement="mat" onSee={() => { setSawEnding(true); setAwayCard(false); auto.dismissFinished(); }}
      onWatch={finished && reelable(finished) ? () => setWatching(finished) : undefined} />}
    <AutoReelLayer saved={watching} onClose={() => setWatching(null)} />
    {phone ? <PhoneMat {...phoneProps} /> : <>
      {briefing}
      <header className="playtest-topbar battle-versus-hud">
        <HudFighter game={game} seat={human} side="player" title={agentName} kicker={friendly ? undefined : wornTitle} />
        <div className="versus-center" aria-label={`Round ${game.round}`}><span>ROUND</span><b>{game.round}</b>{(wearTable === "on" || assisted) && <div className="versus-wear">{wearTable === "on" && <DurabilityStamp size="sm" />}{assisted && <CarePackageStamp size="sm" />}</div>}</div>
        <HudFighter game={game} seat={computer} side="ai" title={computer.isBoss ? bossTitle(game) : opponentTitle ?? (crowd ? "TARGET" : "COMPUTER")} kicker={opponentTitle ? "OPPONENT" : undefined} />
        {/* The opponent's draw pile has no box on the table: their riffle hangs under their side of the score bar. */}
        <span className="battle-hud-deck battle-hud-deck--ai"><DeckRiffle events={game.events} seat={computer.id} size="small" still={reducedMotion} /></span>
        {/* Free-for-All: every opponent as a chip hanging under the score bar, always on screen; tap one to target it. */}
        {crowd && <TargetChips game={game} me={HUMAN} target={COMPUTER} attacker={declared && declared.playerId !== HUMAN ? declared.playerId : null} onTarget={(seat) => setTargetPick(seat)} />}
      </header>
    </>}

    {/* The result (app/result/match-result.tsx): one short K.O. beat, then one settled sheet with one primary. The payroll,
        Incident Report, K.O. Comic and Sensei's Review open only when the player asks. */}
    {settled && !resultless && <MatchResult game={game} session={session} human={HUMAN} saved={finished} filed={filed} friendly={friendly} story={story}
      matchId={matchIdFor(session.setup)} banterMode={banterMode(session.setup.event)} personnelId={finished ? `${matchIdFor(session.setup)}:${finished.decisions.length}` : ""}
      reportable={game.players.length === 2 && session.setup.mode === "quick-duel"} reviewable={!friendly && !session.setup.position}
      arrivedFinished={sawEnding} still={reducedMotion} motion={motion}
      verdict={<EventVerdict game={game} setup={session.setup} human={HUMAN} decisions={finished?.decisions.length ?? 0} assisted={session.turnSplit(HUMAN).autoTurns > 0} filed={filed} />}
      notes={<>{durabilityOn(game.definition) && <p className="result-house-rule"><DurabilityStamp /><span>House rule on: Weapons and Armor wore out with use, could break, and cost their Wear price.</span></p>}{carePackageOn(game.definition) && <CarePackageNote won={game.winner === HUMAN} />}</>}
      onWatch={finished && reelable(finished) ? () => setWatching(finished) : undefined} onRematch={onRematch} onExit={onExit} />}
    {loadoutSeat !== null && <LoadoutPanel game={game} seat={game.players[loadoutSeat]} title={loadoutSeat === HUMAN ? "You" : "Opponent"} onInspect={(card) => { setLoadoutSeat(null); setInspected(card as MatCard); }} onClose={() => setLoadoutSeat(null)} />}
    {combosSeat !== null && <KnownCombosSheet game={game} seat={game.players[combosSeat]} title={combosSeat === HUMAN ? "You" : "Opponent"} onInspect={(card) => { setCombosSeat(null); setInspected(card as MatCard); }} onClose={() => setCombosSeat(null)} />}

    {!phone && <>
    <section className={`playtest-arena${illustratedStage ? " playtest-arena--illustrated" : ""}`}>
      <div className={`mat-stage${illustratedStage ? " has-backdrop" : ""}`} aria-hidden="true">
        {stageBackdropUrl && <img key={stageBackdropUrl} src={stageBackdropUrl} alt="" decoding="async" />}
        <span className="mat-stage-burst" />
        {worldVariant && <span className="mat-stage-world-note">{worldVariant.replace(/-/g, " ").replace(/^./, (letter) => letter.toUpperCase())}</span>}
        {!illustratedStage && <>
          <span className="mat-stage-curtain mat-stage-curtain--left" />
          <span className="mat-stage-curtain mat-stage-curtain--right" />
          <span className="mat-stage-floor" />
        </>}
      </div>
      <section className="playtest-table">
        <div className="fighter-column fighter-column--player">{human.roster && <EngineRosterRail seat={human} tags={legal.filter((action) => action.type === "tag")} onTag={act} />}<SeatPanel game={game} seat={human} sprites={sprites} moment={vfx ? { id: vfx.id, zone: vfx.impact?.zone ?? null, damage: vfx.impact?.damage ?? 0, reversal: vfx.impact?.reversal ?? false } : null} impact={vfx?.impact?.side === "human" ? vfx.impact : null} impactKey={vfx?.id} still={reducedMotion} onLoadout={() => setLoadoutSeat(human.id)} overlay={seatOverlay?.(human)} decor={seatDecor?.(human)} label="You" vfx={vfx?.human} vfxVariant={vfx ? vfx.id % 5 : undefined} onInspect={setInspected} onOpenCombo={game.comboRules ? () => setCombosSeat(HUMAN) : undefined} /></div>
        <div className={`combat-stage-column${crowd ? " has-ffa-ring" : ""}`}>
          {computer.isBoss && !over && <BossTelegraphStrip game={game} tick={tick} still={reducedMotion} />}
          <CombatStage game={game} phase={phase} location={currentLocation} selected={selected} incoming={incoming} exchange={exchange} log={log} coach={guided ? coach : null} preview={selectedPreview} takeTheHit={previews.takeTheHit} onInspect={setInspected} onDropCard={(instanceId) => { const card = human.hand.find((entry) => entry.instanceId === instanceId); if (card) commitHandCard(card); }} />
          {commentaryOn && <CommentaryDesk lines={touring ? [] : commentary} still={reducedMotion} />}
          {phase === "ai-ready" && !over && <span className="ai-thinking"><i /><i /><i /> {game.pendingChoice ? "Computer is deciding" : "Clipboard thinking"}</span>}
        </div>
        <div className={`fighter-column fighter-column--enemy${computer.isBoss ? " fighter-column--boss" : ""}`}>{computer.roster && <EngineRosterRail seat={computer} tags={[]} />}<SeatPanel game={game} seat={computer} sprites={sprites} moment={vfx ? { id: vfx.id, zone: vfx.impact?.zone ?? null, damage: vfx.impact?.damage ?? 0, reversal: vfx.impact?.reversal ?? false } : null} impact={vfx?.impact?.side === "computer" ? vfx.impact : null} impactKey={vfx?.id} still={reducedMotion} onLoadout={() => setLoadoutSeat(computer.id)} overlay={seatOverlay?.(computer)} decor={seatDecor?.(computer)} label={computer.isBoss ? `Boss · ${bossTitle(game)}` : "Computer"} enemy vfx={vfx?.computer} vfxVariant={vfx ? vfx.id % 5 : undefined} onInspect={setInspected} /></div>
      </section>
    </section>

    <HandFan cards={human.hand} raised={handRaised} idle={phase === "player-initiate" && !human.hand.some(handCardEnabled)} answering={handChoice?.kind ?? null} heading={autoOn ? "Auto is playing it; press a card to read it." : handHeading(game, phase, handChoice, human)} selectedId={autoOn ? auto.pickId : selectedId} auto={autoOn} enabled={handCardEnabled} hintFor={(card) => handChoice ? answerHint(handChoice) : actionHint(primaryAction(legal, card))} previewFor={(card) => card.instanceId && handCardEnabled(card) ? previews.byCard[card.instanceId] ?? null : null} onPress={autoOn ? (card) => setInspected(card as MatCard) : pressHandCard} onHover={hoverHand} onInspect={setInspected} onToggle={toggleHand}
      why={handReasons(game, HUMAN)}
      pill={autoOn && !over ? <AutoTakeOverBar auto={auto} variant="desk" /> : pill} />

    {/* Mat utilities float as small chips beside the hand toggle (wide screens) or after the mat (phones). */}
    <footer className="qd-mat-utilities" aria-label="Quick Duel utilities">
      <button type="button" onClick={() => setDeskView("market")}>Market</button><button type="button" onClick={requestLeave} aria-haspopup={onKeep && !over ? "dialog" : undefined}>Leave the mat</button>
      {/* The rest of the mat's tools fold into one menu, so the hand has room to breathe. */}
      <details className="qd-mat-more" ref={moreMenu}><summary>More</summary><div className="qd-mat-more__menu"><button type="button" onClick={fromMoreMenu(() => setLogOpen(true))}>Fight log</button><button type="button" onClick={fromMoreMenu(() => setDeskView("belt"))}>Belt ledger</button>{layout.fits && <button type="button" onClick={fromMoreMenu(() => layout.setLayout("auto"))}>Phone layout</button>}</div></details>{!over && <AutoButton auto={auto} variant="desk" />}<button type="button" className="qd-sound-toggle" aria-pressed={sound.enabled} title={sound.enabled ? "Sound on (Paper Foley)" : "Sound off"} onClick={() => setFoleySettings({ enabled: !sound.enabled })}><span className="qd-sound-icon" aria-hidden="true">{sound.enabled ? "♪" : "×"}</span><span className="qd-sound-label">{sound.enabled ? "Sound on" : "Sound off"}</span></button>
      <span className="qd-mat-rules">Rules {game.definition.rulesVersion} · engine</span>
    </footer>
    </>}

    {deskView && phone && <PhoneDesk {...phoneDeskProps(deskView)} />}
    {deskView && !phone && <AscendDesk game={game} view={deskView} legal={legal} onView={setDeskView} onAct={deskAct} onInspect={setInspected} onClose={() => setDeskView(null)} onFinish={pass && phase === "player-ascend" ? () => act(pass) : null} />}
    {equipChoices && <div className="qd-choice" role="presentation"><section ref={equipSheet} className="qd-choice__sheet tone-action" role="dialog" aria-modal="true" aria-labelledby="equip-choice-title" aria-describedby="equip-choice-prompt">
      <header className="qd-choice__head"><div><span className="qd-choice__eyebrow">Two Hands, no more</span><h2 id="equip-choice-title">Make room for {findInstance(game, equipChoices[0].cardId!)?.name}</h2><p id="equip-choice-prompt">Your Hands are full. Equipping this Weapon discards {equipChoices.length > 1 ? "the Weapon you choose" : "the Weapon below"} first.</p></div></header>
      <div className="qd-choice__options has-cards">{equipChoices.map((action, index) => { const replaced = (action.replaceCardIds ?? []).map((id) => findInstance(game, id)).filter(Boolean) as MatCard[]; return <button type="button" className="is-card" autoFocus={index === 0} key={(action.replaceCardIds ?? []).join("+") || index} onClick={() => { setEquipChoices(null); act(action); }}>
        {replaced[0] && <span className="qd-choice__art"><CardPicture card={replaced[0]} lazy={false} /></span>}
        <span className="qd-choice__text"><span className="qd-choice__kind">Discard and equip</span><b>{replaced.map((card) => card.name).join(" + ") || "Weapon"}</b><small>Discarded to free its Hands</small></span>
      </button>; })}</div>
      <footer className="qd-choice__secondary"><button type="button" onClick={() => setEquipChoices(null)}>Keep my Weapons</button></footer>
    </section></div>}
    {orienting && <SpotlightTour view={tour.view} title={FIRST_MATCH_TOUR.title} guide={{ name: tour.guide.name, art: fighterIllustrationUrl({ name: tour.guide.art ?? tour.guide.name, catalogId: "" } as MatCard) }} still={reducedMotion}
      hold={facingOff || packOpen || Boolean(sceneReveal) || Boolean(vfx) || over} shield={Boolean(vfx) && !facingOff && !packOpen && !sceneReveal && !over} onNext={tour.next} onPause={tour.pause} onResume={tour.resume} onSkip={tour.skip} onFinish={tour.finish}
      returnFocus={() => shellRef.current?.querySelector<HTMLElement>(".pm-dock-primary, .qd-pill-primary") ?? null} />}
    {dialogChoice && (dialogChoice.kind === "combo-draft"
      ? <ComboOfferSheet key={dialogChoice.options.map((option) => option.id).join()} sheet={draftSheet(game, dialogChoice)} eyebrow="Your decision · one free Combo" title={choiceTitle(dialogChoice)} prompt={choicePrompt(game, dialogChoice, HUMAN)} onAnswer={choose} />
      : <ChoiceDialog game={game} pending={dialogChoice} zones={zonePreview.current} onChoose={choose} />)}
    {offerSheetOpen && <ComboOfferSheet key={offerSheet.offers[0]?.instanceId} sheet={offerSheet} eyebrow="Breakthrough · offered once this match" title="Breakthrough!" prompt={`You performed the pattern of ${offerSheet.offers[0]?.name ?? "a Combo"}. Learn it free now, or close this and open the chip again before it lapses. Once it passes, it is not offered again this match.`} onAnswer={(action) => { setOfferOpen(false); act(action); }} onLater={() => setOfferOpen(false)} />}
    {logOpen && <FightLogDialog transcript={<CommentaryTranscript lines={commentary} />} onClose={() => setLogOpen(false)}>{autoLog ? <AutoLogLines lines={autoLog} /> : log.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</FightLogDialog>}
    {inspected && <Suspense fallback={null}><CardInspector card={inspected as never} imageUrl={artistUrl(inspected) ?? cardPlaceholderUrl} face={isDigitalCard(inspected) ? <CardPicture card={inspected} lazy={false} price /> : inspected.cardType === "Character" ? <CharacterCard fighter={inspected as unknown as CharacterCardData} lazy={false} /> : undefined} edition={isDigitalCard(inspected) ? "second-printing" : undefined} {...inspectedProgram} saved={false} positionLabel="Quick Duel card" onToggleSaved={() => undefined} onClose={() => setInspected(null)} /></Suspense>}
  </main></WearTableContext.Provider></SeatContext.Provider>;
}

function HudFighter({ game, seat, side, title, kicker }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; title: string; kicker?: string }) {
  const percent = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  const { trail, healed, hurt } = useHpTrail(percent);
  const portrait = fighterIllustrationUrl(seat.character as MatCard) ?? artistUrl(seat.character as MatCard);
  const moods = hpMood(seat);
  const notches = Math.max(1, Math.floor(seat.maxHp / 5));
  return <div data-tour={side === "player" ? "hud-self" : "hud-opponent"} className={`battle-hud-fighter battle-hud-fighter--${side} hp-tier-${healthTier(seat.hp, seat.maxHp)} hp-band-${hpBand(percent)}${moods.map((mood) => ` hp-${mood}`).join("")}`} style={{ "--hp-progress": `${percent}%` } as CSSProperties}>
    {/* Phones: the fighter columns scroll away during an exchange, so the HUD carries a small portrait token. */}
    {portrait && <picture key={hurt} className={`hud-portrait${hurt ? " is-hurt" : ""}`} aria-hidden="true"><img src={portrait} alt="" decoding="async" {...facingProps(portrait)} /></picture>}
    <span><small>{side === "player" ? (kicker && kicker !== "Field Agent" ? `YOU · ${kicker}` : "YOU") : seat.isBoss ? "BOSS" : kicker ?? "COMPUTER"} · {seat.character.name}</small></span><b>{title}</b>
    <div className="hp-row"><strong>{seat.hp}<small> HP</small><span className="hp-tier-word" aria-hidden="true">{healthTierWord(seat.hp, seat.maxHp)}</span></strong><i role="progressbar" aria-label={`${seat.character.name} health${moods.length ? `, ${moods.join(", ")}` : ""}`} aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp} aria-valuetext={hpValueText(seat.hp, seat.maxHp)}>
      <em className="hp-trail" style={{ width: `${Math.max(trail, percent)}%` }} />
      <em className="hp-fill" style={{ width: `${percent}%` }}>
        <span className="hp-gloss" />
        {moods.includes("poisoned") && <span className="hp-bubbles">{Array.from({ length: 7 }, (_, index) => <i key={index} style={{ left: `${8 + index * 13}%`, animationDelay: `${(index * 370) % 2100}ms` }} />)}</span>}
        {moods.includes("burning") && <span className="hp-flames" />}
        {moods.includes("frozen") && <span className="hp-frost" />}
        {moods.includes("soaked") && <span className="hp-wave" />}
      </em>
      <span className="hp-notches" style={{ "--notches": notches } as CSSProperties} />
      {healed > 0 && <span key={healed} className="hp-heal" />}
    </i>
    {moods.includes("guarded") && <b className="hp-shield" title="Guarded: damage is reduced">⛨</b>}
    {moods.includes("bleeding") && <span className="hp-drips"><i /><i /><i /></span>}
    {moods.includes("burning") && <span className="hp-sparks"><i /><i /><i /><i /></span>}
    </div>
    <MomentumMeter game={game} seat={seat} />
  </div>;
}

/** Tag Team / Boss Blitz roster: who is active, who is benched, who is down, and the tag buttons. */
function EngineRosterRail({ seat, tags, onTag }: { seat: EngineSeat; tags: EngineAction[]; onTag?: (action: EngineAction) => void }) {
  const { me: HUMAN } = useSeats();
  const roster = seat.roster ?? [];
  const side = seat.id === HUMAN ? "player" : "ai";
  const owner = side === "player" ? "Your team" : "Their team";
  const standing = roster.filter((entry) => !entry.knockedOut).length;
  return <section className={`roster-rail roster-rail--${side}`} aria-label={`${owner}: ${standing} of ${roster.length} fighters standing`}>
    <header><span>{owner}</span><b>{standing} / {roster.length} standing</b></header>
    <ol>{roster.map((entry, index) => {
      const active = index === seat.activeIndex;
      const hp = active ? seat.hp : entry.hp ?? 0;
      const maxHp = active ? seat.maxHp : entry.maxHp ?? seat.maxHp;
      const percent = Math.max(0, Math.min(100, Math.round(hp / Math.max(1, maxHp) * 100)));
      const tag = tags.find((action) => action.fighterIndex === index);
      const card = entry.character as MatCard;
      return <li key={`${card.catalogId}-${index}`} className={`roster-slot${active ? " is-active" : ""}${entry.knockedOut ? " is-ko" : ""}`}>
        <span className="roster-portrait" aria-hidden="true"><img src={fighterIllustrationUrl(card) ?? artistUrl(card) ?? cardPlaceholderUrl} alt="" />{entry.knockedOut && <b>K.O.</b>}</span>
        <span className="roster-copy"><b>{card.name}</b><span className="roster-hp" role="meter" aria-label={`${card.name} HP`} aria-valuemin={0} aria-valuemax={maxHp} aria-valuenow={hp}><i style={{ width: `${percent}%` }} /></span><small>{entry.knockedOut ? "K.O." : active ? "On the mat" : `${hp}/${maxHp} HP`}</small></span>
        {tag && onTag && <button type="button" className="roster-action roster-action--tag" data-label="Tag in" onClick={() => onTag(tag)} aria-label={`Tag ${card.name} in`} />}
      </li>;
    })}</ol>
  </section>;
}

const ids = (cards: EngineCard[]) => cards.map((card) => card.id ?? card.catalogId);

/** A card's printed name in the session's printing (app/mat/session-card-name.ts). */
const findCardName = (game: EngineGame, catalogId: string) => sessionCardName(game as unknown as CardNameSource, catalogId);

/** Status moments (engine `arena-effect` events) as mat cues: app/mat/status-cues.ts reads each status's polarity from its
 *  data. The prop itself plays on the fighter's card (app/mat/arena-card-fx.tsx) or, on a phone, as the fighter's own
 *  moment (app/mat/phone-mat.tsx). */
function statusMomentVfx(status: StatusVfx): Omit<Vfx, "id"> {
  return { screen: status.shake ? "impact" : undefined, cue: status.cue, cueScale: status.cueScale, tone: status.tone, announcement: status.announcement, accent: status.accent, ...(status.status ? { status: status.status } : {}) };
}

/** Where and how hard the latest Attack landed, for the marks on the defender's portrait. */
function impactOf(attack: { [key: string]: unknown }, side: "human" | "computer", ko: boolean): Impact {
  return { side, zone: typeof attack.zone === "string" ? attack.zone : null, damage: Math.max(0, Number(attack.damage) || 0), ko, reversal: Boolean(attack.reversal) };
}

function vfxFor(events: { type: string; [key: string]: unknown }[], game: EngineGame, belts: EngineGame["definition"]["progression"]["belts"], HUMAN: number): Omit<Vfx, "id"> | null {
  const knockout = events.find((event) => event.type === "knockout");
  const attack = [...events].reverse().find((event) => event.type === "attack");
  const promotion = events.find((event) => event.type === "promotion");
  const side = (id: unknown): "human" | "computer" => id === HUMAN ? "human" : "computer";
  const arena = statusVfx(events, side);
  if (attack && arena && statusTakesOverAttack(arena, side(attack.defender))) {
    const attacker = side(attack.attacker); const defender = side(attack.defender);
    return { impact: impactOf(attack, defender, Boolean(knockout)), [attacker]: "attack" as VfxKind, [defender]: knockout ? "ko" as VfxKind : "hit" as VfxKind, screen: "impact", cue: knockout ? "K.O.!" : arena.cue, cueScale: knockout ? 1.7 : arena.cueScale ?? 1.4, tone: "damage", announcement: arena.announcement, accent: knockout ? undefined : arena.accent, ...(arena.status ? { status: arena.status } : {}) };
  }
  if (!attack && arena) return statusMomentVfx(arena);
  // A status that helps (or one landing on the striker) leaves the exchange's own look and plays on its fighter.
  const gained = attack && arena?.status ? { status: arena.status } : {};
  if (attack) {
    const damage = Number(attack.damage);
    const blocked = damage <= 0;
    const tier = IMPACT_WORDS.find((entry) => damage >= entry.min) ?? IMPACT_WORDS[IMPACT_WORDS.length - 1];
    const word = tier.words[game.events.length % tier.words.length];
    const attacker = side(attack.attacker); const defender = side(attack.defender);
    const kinds: Partial<Record<"human" | "computer", VfxKind>> = { [attacker]: "attack", [defender]: knockout ? "ko" : blocked ? "block" : "hit" };
    return {
      ...kinds, ...gained, impact: impactOf(attack, defender, Boolean(knockout)), screen: blocked ? undefined : "impact", cue: knockout ? "K.O.!" : blocked ? "BLOCK!" : word, cueScale: knockout ? 1.7 : blocked ? 1.1 : tier.scale,
      tone: blocked ? "block" : "damage",
      announcement: knockout ? "The field test has reached a conclusive impact." : blocked ? "Defense filed. The hit has been redirected to the paperwork." : `${damage} damage certified.`,
    };
  }
  if (promotion) {
    const who = side(promotion.player);
    const previous = belts[Number(promotion.from)]?.name ?? "Previous";
    return { [who]: "promotion", screen: "scene", cue: who === "human" ? "BELT UP!" : "RANK SHIFT!", tone: "promotion", announcement: `${previous} to ${promotion.belt}. Certification approved.`, promotion: { side: who, belt: String(promotion.belt), previous } };
  }
  if (events.some((event) => event.type === "scene-change")) return { screen: "scene", cue: "SCENE CHANGE", tone: "summary", announcement: `Scene changed to ${game.currentLocation?.name ?? "the next location"}.` };
  return null;
}


/** Starts a card drag the combat stage accepts as "use this card". */
function beginCardDrag(event: DragEvent<HTMLElement>, card: EngineCard, allowed: boolean) {
  if (!allowed || !card.instanceId) { event.preventDefault(); return; }
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("application/x-dojo-card", card.instanceId);
}

type HandFanProps = {
  cards: EngineCard[];
  raised: boolean;
  idle: boolean;
  answering: EnginePending["kind"] | null;
  heading: string;
  selectedId: string | null;
  enabled: (card: EngineCard) => boolean;
  hintFor: (card: EngineCard) => string | undefined;
  previewFor: (card: EngineCard) => PreviewLine | null;
  onPress: (card: EngineCard) => void;
  /** A mouse pointer entered or left the hand: raising it saves a click on "Show hand". */
  onHover: (inside: boolean) => void;
  onInspect: (card: MatCard) => void;
  onToggle: () => void;
  /** Why a card the engine did not offer can't be played now, by instance ID (engine/why-not.mjs via app/mat/why-chip.ts). */
  why: HandWhy;
  pill: ReactNode;
  /** Auto is playing the seat: the hand is dimmed, to read only, and the card Auto picked stands up. */
  auto?: boolean;
};

/**
 * The hand as a free-floating fan along the bottom edge: no panel, cards tucked low until hover,
 * keyboard focus, a tap, a selection or an answer window raises them. The ledger (counters) and
 * the action pill sit in their own columns, so the fan can never cover them.
 */
function HandFan({ cards, raised, idle, answering, heading, selectedId, enabled, hintFor, previewFor, onPress, onHover, onInspect, onToggle, why, pill, auto }: HandFanProps) {
  const moveFocus = (event: ReactKeyboardEvent<HTMLOListElement>) => {
    const faces = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(".qd-hand-card-face"));
    const index = faces.findIndex((face) => face.parentElement?.contains(document.activeElement));
    if (index < 0) return;
    const target = ({ ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: faces.length - 1 } as Record<string, number>)[event.key];
    if (target === undefined) return;
    event.preventDefault();
    faces[Math.max(0, Math.min(faces.length - 1, target))]?.focus();
  };
  const middle = (cards.length - 1) / 2;
  return <section className={`qd-hand${raised ? " is-raised" : ""}${idle ? " is-idle" : ""}${answering ? ` is-answering is-answering--${answering}` : ""}${selectedId ? " has-selection" : ""}${auto ? " is-auto" : ""}`} aria-label="Your hand">
    <div className="qd-hand-fan-zone" data-pager-ignore="" onPointerEnter={(event) => event.pointerType === "mouse" && onHover(true)} onPointerLeave={(event) => event.pointerType === "mouse" && onHover(false)}>
      <ol className="qd-hand-fan" id="qd-hand-fan" aria-label={`Your hand, ${cards.length} card${cards.length === 1 ? "" : "s"}. ${heading}`} onKeyDown={moveFocus}>
        {cards.map((card, index) => <HandCard key={card.instanceId} card={card} offset={index - middle} total={cards.length} selected={selectedId === card.instanceId} playable={enabled(card)} why={why(card.instanceId)} answer={Boolean(answering) && enabled(card)} hint={hintFor(card)} preview={previewFor(card)}
          auto={auto} onPress={() => onPress(card)} onInspect={() => onInspect(card)} />)}
      </ol>
    </div>
    <div className="qd-hand-bar">
      <div className="qd-hand-handle">
        <button type="button" className="qd-hand-toggle" aria-expanded={raised} aria-controls="qd-hand-fan" onClick={onToggle}><i aria-hidden="true">{raised ? "▾" : "▴"}</i>{raised ? "Tuck hand" : "Show hand"}</button>
      </div>
      {pill}
    </div>
  </section>;
}

/** `auto`: Auto holds the hand; pressing a card reads it, and the selected card is the one Auto is about to play. */
function HandCard({ card, offset, total, selected, playable, why, answer, hint, preview, auto = false, onPress, onInspect }: { card: MatCard; offset: number; total: number; selected: boolean; playable: boolean; why: WhyReason; answer: boolean; hint?: string; preview: PreviewLine | null; auto?: boolean; onPress: () => void; onInspect: () => void }) {
  const kindLabel = String(card.details?.Type ?? card.subtype ?? card.cardType);
  const zone = card.zone && card.zone !== "—" ? card.zone : null;
  const focus = card.focusValue ?? card.details?.["Focus Value"];
  const action = playable && hint ? hint : null;
  const autoPick = auto && selected;
  // A badged face names its own type, number and zone (the shape language); the file tab is for faces without a badge
  // (First Printing rasters and the Case File face). While Auto holds the hand no card wears a why-chip.
  const badged = useBadgedFace(card);
  const playState = auto ? undefined : playStateOf(playable, why);
  const speech = useHandCardSpeech(card, playStateOf(playable, why));
  const state = auto ? (autoPick ? "Auto is playing this card. Press to read it." : "Press to read it.")
    : selected ? (action ? `Selected. Press again to ${action}.` : `Selected. ${liftedWhy(card, why)}`) : action ? `Press to look closer, then again to ${action}.` : `Not playable now. ${badged ? liftedWhy(card, why) : ""} Press to look closer.`;
  const label = `${badged ? speech : `${card.name}, ${kindLabel}${zone ? `, ${zone}` : ""}`}${refinedCardWords(card)}${carePackageCardWords(card)}. ${state}${preview ? ` ${previewSentence(preview)}` : ""}`;
  // The fan pose lives on the slot, so the card inside stays free for useCardMotion's draw animation.
  return <li className={`qd-hand-slot${playable ? " is-playable" : " is-unplayable"}${answer ? " is-answer" : ""}${selected ? " is-selected" : ""}${autoPick ? " is-auto-pick" : ""}${badged ? " is-digital" : ""}`} style={{ "--fan-offset": offset, "--fan-total": total } as CSSProperties}>
    <article className={`qd-hand-card qd-hand-card--${cardKind(card)}`} draggable={playable} onDragStart={(event) => beginCardDrag(event, card, playable)} data-card-id={card.id}>
      <button type="button" className="qd-hand-card-face" {...tourCard(selected && !auto ? "hand-card standing-card" : "hand-card", card)} aria-disabled={!playable || undefined} aria-label={label} onClick={onPress}>
        {!badged && <span className="qd-hand-card-tab" aria-hidden="true"><b>{action ?? kindLabel}</b>{zone && <i>{zone}</i>}{focus !== undefined && focus !== null && focus !== "—" && <em title="Focus value">{focus}</em>}</span>}
        <span className="qd-hand-card-art"><CardPicture card={card} state={playState} /></span>
        <CarePackageMark card={card} />
        <RefinedMark card={card} />
        {preview && <span className={`qd-hand-card-preview ${previewClass(preview)}`} aria-hidden="true">
          <b><i>{PREVIEW_ICON[preview.tone]}</i>{preview.whose === "opponent" ? "→ " : ""}{preview.headline}</b>
          {/* The numbers behind it read once the card stands up and zooms. */}
          <span className="qd-hand-card-preview-more"><small>{preview.detail}</small>{preview.zones && preview.zones.length > 1 && <small>{zoneText(preview)}</small>}{preview.breakdown && <small>{preview.breakdown}</small>}</span>
        </span>}
      </button>
      {/* The whole card at reading size, popped above a hovered, focused or selected digital card. */}
      {badged && <span className="qd-hand-pop" aria-hidden="true"><CardPicture card={card} state={playState} /></span>}
      {/* Auto's pick carries the Auto tape instead: the card itself already opens it to read. */}
      {autoPick ? <span className="qd-hand-card-auto" aria-hidden="true">Auto</span> : <button type="button" className="qd-hand-card-inspect" onClick={onInspect} aria-label={`Inspect ${card.name}`}>Inspect</button>}
    </article>
  </li>;
}

function PlayCard({ card, selected, disabled, hint, onClick, onInspect, price }: { card: MatCard; selected?: boolean; disabled?: boolean; hint?: string; onClick?: () => void; onInspect: () => void; price?: string }) {
  const kind = cardKind(card);
  const wearTable = useWearTable();
  const worn = price !== undefined && wearTable === "on" && wearPrice(card) !== null;
  const canDrag = !disabled && Boolean(onClick);
  // A digital card is its whole face, price tag included; the art-window crop and its meta line are for rasters.
  const digital = hasDigitalFace(card);
  return <article className={`play-card play-card--${kind} ${selected ? "is-selected" : ""} ${disabled ? "is-disabled" : ""}${digital ? " is-digital" : ""}`} draggable={canDrag} onDragStart={(event) => beginCardDrag(event, card, canDrag)} data-card-id={card.id}>
    <button className="play-card-main" {...(price !== undefined ? tourCard("market-card", card) : {})} disabled={disabled || !onClick} onClick={onClick} aria-label={price !== undefined ? buyLabel(`${hint ?? "Use"} ${card.name}`, Number(price), worn) : `${hint ?? "Use"} ${card.name}`}>
      {digital ? <span className="play-card-face"><CardPicture card={card} price={price !== undefined} /></span> : <span className="play-card-art-window"><CardPicture card={card} /></span>}
      <span className="play-card-kind">{hint && !disabled ? hint : card.subtype || card.cardType}</span>
      <span className="play-card-fallback"><b>{card.name}</b><small>{(card.rulesText ?? "No additional effect.").slice(0, 88)}</small><em>{card.catalogId}</em></span>
      <span className="play-card-meta"><b className={worn ? "is-worn" : undefined}>{worn && <WearGlyph />}{price ?? card.fpCost ?? "—"}<small> COST</small></b><strong>{card.focusValue ?? "—"}<small> FOCUS</small></strong><em>{card.zone ?? "—"} · {card.timing ?? "—"}</em></span>
    </button>
    <button className="play-card-inspect" onClick={onInspect} aria-label={`Inspect ${card.name}`}>Inspect</button>
  </article>;
}

function SeatPanel({ game, seat, label, enemy, vfx, vfxVariant, onInspect, onOpenCombo, onLoadout, overlay, decor, impact, impactKey, still = false, sprites, moment }: { sprites?: TableProps["sprites"]; moment?: { id: number; zone: string | null; damage: number; reversal: boolean } | null; impact?: Impact | null; impactKey?: number; still?: boolean; game: EngineGame; seat: EngineSeat; label: string; enemy?: boolean; vfx?: VfxKind; vfxVariant?: number; onInspect: (card: MatCard) => void; onOpenCombo?: () => void; onLoadout: () => void; overlay?: ReactNode; decor?: { className?: string; panel?: ReactNode } | null }) {
  const belts = game.definition.progression.belts;
  const fighter = seat.character as MatCard;
  const art = fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl;
  const belt = belts[seat.beltIndex];
  const nextBelt = belts[seat.beltIndex + 1];
  const xpProgress = nextBelt ? Math.max(0, Math.min(100, (seat.xp - belt.xp) / Math.max(1, nextBelt.xp - belt.xp) * 100)) : 100;
  const hpProgress = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  const stats = seatStats(game, seat);
  const statuses = statusLabels(seat, game);
  // What the player's Gold Stars bought for this seat's fighter (app/forge/workshop-table.ts), as the table recorded it.
  const commendation = carriedUpgrades((game as unknown as { tableOptions?: Parameters<typeof carriedUpgrades>[0] }).tableOptions, seat.id, fighter.catalogId).commendation;
  // The Combos a fighter knows are looked up in their loadout, and in Known Combos from the Combos chip.
  const combos = comboChip(game, seat);
  const pose = useFighterPose({ game, seat, vfx: vfx === "attack" || vfx === "hit" || vfx === "block" || vfx === "ko" || vfx === "promotion" ? vfx : undefined, vfxId: moment?.id, zone: moment?.zone, damage: moment?.damage, reversal: moment?.reversal, pinned: sprites?.pinned?.[seat.id] ?? null, still });
  return <section className={`fighter-panel fighter-dossier living-fighter-card paper-stack hp-tier-${healthTier(seat.hp, seat.maxHp)} ${enemy ? "is-enemy" : ""}${seat.isBoss ? " is-boss" : ""}${decor?.className ? ` ${decor.className}` : ""}${vfx ? ` ddb-vfx-${vfx} ddb-vfx-v${vfxVariant ?? 0}` : ""}`} data-side={enemy ? "ai" : "player"} data-fighter={presentationSlug(fighter.name)}>
    <i className="fighter-paperclip" aria-hidden="true" />
    <header className="fighter-card-heading"><div><span>{label}</span><button className="fighter-dossier-name" onClick={() => onInspect(fighter)}>{fighter.name}</button></div><b className="fighter-belt-badge" data-belt={presentationSlug(belt.name)}>{belt.name}<small>BELT</small></b></header>
    <div className="fighter-vitality" aria-label={`${fighter.name} has ${seat.hp} of ${seat.maxHp} HP`}>
      <div><StatGlyph stat="HP" /><b>{seat.hp}</b><span>/ {seat.maxHp} HP</span></div>
      <span className="fighter-hp-track" role="progressbar" aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp}><i style={{ width: `${hpProgress}%` }} /></span>
    </div>
    <button type="button" className="fighter-panel-art fighter-card-illustration" onClick={() => onInspect(fighter)} aria-label={`Inspect ${fighter.name}`}><span className="fighter-art-halo" aria-hidden="true" />{sprites ? <FighterSprite card={fighter} pose={pose} alt={fighter.name} still={still} fallback={art} onPose={(live) => sprites.onPose?.(seat.id, live)} /> : <img src={art} alt={fighter.name} decoding="async" />}{overlay}<HitFeedback hp={seat.hp} impact={impact} impactKey={impactKey} still={still} /><span>Inspect fighter</span></button>
    <div className="fighter-stats fighter-stats--combat" aria-label={`${fighter.name} combat statistics`}>
      {([["ATK", stats.atk], ["DEF", stats.def], ["SPD", stats.speed]] as const).map(([stat, value]) => <b key={stat}><StatGlyph stat={stat} /><small>{stat}</small><span>{value}</span></b>)}
    </div>
    <div className="fighter-resource-strip">
      <div className="fighter-xp-meter"><span><b>{seat.xp} XP</b><small>{nextBelt ? `${nextBelt.xp} for ${nextBelt.name}` : "Final certification"}</small></span><i role="progressbar" aria-label={`${fighter.name} Belt progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(xpProgress)}><em style={{ width: `${xpProgress}%` }} /></i></div>
      <b className="fighter-focus-seal"><StatGlyph stat="FP" /><span>{seat.focus}</span><small>FOCUS</small></b>
    </div>
    <div className="fighter-status-tray" aria-label={`${fighter.name} current statuses`}>{statuses.map((status) => <span key={status}>{status}</span>)}</div>
    <p className="fighter-ability"><b>Registered ability</b><span>{fighter.rulesText ?? "No additional ability."}</span>{commendation && <span className="fighter-commendation"><b>Field Commendation: {commendation.label}</b> {commendation.line}</span>}</p>
    <button type="button" className="fighter-loadout" onClick={onLoadout} aria-haspopup="dialog" aria-label={`${fighter.name} loadout: ${seat.equipment.length} Equipment${combos ? `, ${combos.known} Combos known` : ""}, see every stat source`}>
      <span className="fighter-loadout__label">Loadout</span>
      <span className="fighter-loadout__gear" aria-hidden="true">{seat.equipment.slice(0, 4).map((item) => <i key={item.instanceId} className={seat.exhaustedEquipment.includes(item.instanceId ?? "") ? "is-exhausted" : ""}>{(item.subtype ?? "E").slice(0, 1)}</i>)}{seat.equipment.length > 4 && <i>+{seat.equipment.length - 4}</i>}</span>
      <small>{seat.equipment.length ? `${seat.equipment.length} equipped` : "Stats"}{combos ? ` · ${combos.known}/${combos.slots} Combos` : ""}</small>
    </button>
    {onOpenCombo && <ComboChip game={game} seat={seat} onOpen={onOpenCombo} className="fighter-combo-chip" />}
    {decor?.panel}
  </section>;
}

function StageSlot({ card, side, label, tour, onInspect }: { card: MatCard | null; side: "player" | "ai"; label: string; tour?: string; onInspect: (card: MatCard) => void }) {
  return <div className={`clash-card-slot clash-card-slot--${side} ${card ? "is-occupied" : ""}`} data-tour={tour}>
    <span>{label}</span>
    {card ? <button type="button" onClick={() => onInspect(card)} aria-label={`Inspect ${card.name}`} key={card.instanceId ?? card.id}>
      <span className="clash-card-art"><CardPicture card={card} lazy={false} /></span>
      <span className="clash-card-copy"><b>{card.name}</b><small>{card.subtype || card.cardType}{card.zone ? ` · ${card.zone}` : ""}</small></span>
    </button> : <div className="clash-card-empty"><i aria-hidden="true" /><small>Waiting</small></div>}
  </div>;
}

function CombatStage({ game, phase, location, selected, incoming, exchange, log, coach, preview, takeTheHit, onInspect, onDropCard }: { game: EngineGame; phase: MatPhase; location: MatCard | null; selected: EngineCard | null; incoming: EngineCard | null; exchange: Exchange | null; log: string[]; coach: string | null; preview: PreviewLine | null; takeTheHit: PreviewLine | null; onInspect: (card: MatCard) => void; onDropCard: (instanceId: string) => void }) {
  const { me: HUMAN, them: COMPUTER } = useSeats();
  const humanCard = selected ?? (incoming ? null : exchange ? (exchange.attacker === HUMAN ? exchange.attackCard : exchange.defenseCard) : null);
  const computerCard = incoming ?? (exchange ? (exchange.attacker === COMPUTER ? exchange.attackCard : exchange.defenseCard) : null);
  const hotZone = game.pendingChoice?.zone ?? (selected ? selected.zone : exchange?.zone ?? exchange?.attackCard?.zone) ?? null;
  const settled = !incoming && !selected && exchange;
  const handleDrop = (event: DragEvent<HTMLDivElement>) => { event.preventDefault(); const id = event.dataTransfer.getData("application/x-dojo-card"); if (id) onDropCard(id); };
  const human = game.players[HUMAN]; const computer = game.players[COMPUTER];
  // The selected card's preview; otherwise, while a strike is incoming, what taking it costs.
  const stageLine = (selected && preview) || (incoming ? takeTheHit : null);
  return <section className={`playtest-combat-desk combat-stage paper-stack state-${phase}`}>
    <header className="combat-stage-heading">
      <button type="button" className="combat-scene-plaque" onClick={() => location && onInspect(location)} aria-haspopup={location ? "dialog" : undefined}>
        <span>Current Scene</span>
        <b>{location?.name ?? "No Location"}</b>
        {location && <i className="combat-scene-plaque-rule">Read rule</i>}
        <small><i>SCENE RULE</i>{location?.rulesText ?? "Locations are switched off for this table. No scene rules apply."}</small>
      </button>
      <div><span>ROUND</span><b>{game.round}</b><small>{PHASE_WORD[phase]}</small></div>
      <GoesFirstNote game={game} me={HUMAN} them={COMPUTER} variant="desk" />
    </header>
    <div className="clash-field" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} aria-label="Combat stage. Drag a playable card here or use its button.">
      <StageSlot card={humanCard as MatCard | null} side="player" label={incoming ? "Your response" : "Your declaration"} onInspect={onInspect} />
      <div className="clash-seal" aria-label={`${hotZone ?? "No"} combat zone`}><span>{settled ? (exchange.damage > 0 ? "HIT" : "BLOCK") : PHASE_WORD[phase]}</span><b>{(hotZone ?? "—").slice(0, 1)}</b><small>{hotZone ?? "Choose a card"}</small></div>
      <StageSlot card={computerCard as MatCard | null} side="ai" label={incoming ? "Incoming strike" : "Opponent filing"} tour={incoming ? "incoming" : undefined} onInspect={onInspect} />
      {stageLine && <div className={`clash-preview ${previewClass(stageLine)}`} aria-hidden="true">
        <span>{selected && preview ? `Preview · ${selected.name}` : "If you take the hit"}</span>
        <b><i>{PREVIEW_ICON[stageLine.tone]}</i>{hpText(stageLine) ?? stageLine.headline}</b>
        <small>{stageLine.headline} · {stageLine.detail}</small>
        {stageLine.zones && stageLine.zones.length > 1 && <small>{zoneText(stageLine)}</small>}
      </div>}
    </div>
    {/* Always mounted, so screen readers hear each new preview. */}
    <p className="sr-only" role="status" aria-live="polite">{stageLine ? `${selected && preview ? selected.name : "Taking the hit"}. ${previewSentence(stageLine)}` : ""}</p>
    {/* The zone strip shows only while a zone is in play; the empty filing lanes stay out of the way. */}
    <div className={`combat-zone-board${hotZone ? "" : " is-idle"}`} aria-label="Combat zones" aria-hidden={!hotZone}>{["High", "Mid", "Low"].map((zone) => <span className={hotZone?.includes(zone) ? "is-hot" : ""} key={zone}><b>{zone.slice(0, 1)}</b>{zone}</span>)}</div>
    {(() => {
      const mine = human.played.filter((card) => !human.equipment.includes(card));
      const theirs = computer.played.filter((card) => !computer.equipment.includes(card));
      return mine.length || theirs.length ? <div className="live-mat-play live-mat-play--stage">
        {mine.length > 0 && <Lane label="Your filed cards" cards={mine} onInspect={onInspect} />}
        {theirs.length > 0 && <Lane label="Opponent filings" cards={theirs} onInspect={onInspect} />}
      </div> : null;
    })()}
    {exchange ? <blockquote className={`impact-readout exchange-receipt is-${exchange.damage > 0 ? "hit" : "block"}`} data-tour="clash-result" key={exchange.key}>
      <header><span>{exchange.damage > 0 ? "Impact certified" : "Block certified"}</span><b>{exchange.zone ?? exchange.attackCard?.zone ?? ""} · {exchange.reversal ? "REVERSAL" : "STRIKE"}</b></header>
      <p><strong>{exchange.attackCard?.name ?? "Attack"}</strong>{exchange.defenseCard ? <> met <strong>{exchange.defenseCard.name}</strong></> : <> met standing defense</>}</p>
      <div><b>{exchange.attack}<small>ATK</small></b><i>−</i><b>{exchange.block}<small>DEF</small></b><i>=</i><strong>{exchange.damage}<small>HP</small></strong></div>
      {exchange.notes.length ? <small>{exchange.notes.slice(0, 4).join(" · ")}</small> : null}
    </blockquote> : <blockquote className="impact-readout"><span>Latest filing</span><p>{log[0] ?? "The bell is about to ring."}</p></blockquote>}
    {coach && <p className="contextual-coach-slip"><span>Decision Coach</span><b>{coach}</b></p>}
  </section>;
}

function Lane({ label, cards, onInspect }: { label: string; cards: EngineCard[]; onInspect: (card: MatCard) => void }) {
  return <section className="mat-lane is-expanded" aria-label={`${label} cards currently on the Live Mat`}>
    <span className="mat-lane-toggle"><span>{label}</span><b>{cards.length ? `${cards.length} CARD${cards.length === 1 ? "" : "S"}` : "CLEAR"}</b></span>
    <div className="mat-lane-cards">{cards.length ? cards.map((card) => <button type="button" onClick={() => onInspect(card)} aria-label={`Inspect ${card.name} filing`} key={card.instanceId}>
      <span className="mat-card-visual"><CardPicture card={card} /></span>
      <span className="mat-card-copy"><b>{card.name}</b><small>{card.subtype || card.cardType}{card.zone ? ` · ${card.zone}` : ""}</small></span>
    </button>) : <p>No cards committed this turn.</p>}</div>
  </section>;
}

const STATION_NAME: Record<DeskView, string> = { market: "Buy", belt: "Belt" };
const STATION_TITLE: Record<DeskView, string> = { market: "Acquisition Desk", belt: "Belt Check" };

/** What the player should do at this station, in one sentence (live Ascend only). `following` is the next step, if any. */
function stationCoach(view: DeskView, following: DeskView | undefined, req: BeltRequirements, affordable: number, healHp: number | null): string {
  if (req.ready && view !== "belt") return `You qualify for ${req.next?.name} Belt. Open the Belt step to promote.`;
  if (healHp !== null && view !== "belt") return `You hold a Training Stripe: spend it in the Belt step to recover ${healHp} HP.`;
  const onward = following ? `go on to the ${STATION_NAME[following]} step.` : "finish your turn.";
  if (view === "market") return affordable ? `Optional: buy up to what your Focus allows (${affordable} card${affordable === 1 ? "" : "s"} in reach). Then ${onward}` : `Nothing in the Market is in reach with your Focus. ${onward.replace(/^./, (letter) => letter.toUpperCase())}`;
  if (healHp !== null && !req.ready) return `Spend a Training Stripe to recover ${healHp} HP, or work toward ${req.next?.name ?? "the next"} Belt. Then finish your turn.`;
  return req.ready ? `Promote to ${req.next?.name} Belt, then finish your turn.` : `${req.nextStep} Then finish your turn.`;
}

function StripeRack({ stripes, live, recover, onAct }: { stripes: StripeStatus; live: boolean; recover?: EngineAction; onAct: (action: EngineAction) => void }) {
  return <div className={`belt-stripes${recover ? " is-ready" : ""}`} role="group" aria-label="Training Stripes">
    <header><span>Training Stripes</span><b>{stripes.held} of {stripes.max} held</b></header>
    <div className="belt-stripe-rack" role="img" aria-label={`${stripes.held} of ${stripes.max} Training Stripes held`}>{Array.from({ length: stripes.max }, (_, index) => <i key={index} className={index < stripes.held ? (stripes.provisional && index === stripes.held - 1 ? "is-new" : "is-held") : ""} />)}</div>
    <p>Spend one to recover {stripes.healHp} HP instead of promoting (one Belt Check action per turn). {stripes.howEarned}</p>
    {live && (recover
      ? <button type="button" className="button primary" onClick={() => onAct(recover)}>Spend a Stripe: recover {stripes.healHp} HP</button>
      : <p className="belt-stripe-blocker" role="status">{stripes.blocker}</p>)}
  </div>;
}

function BeltCheck({ game, seat, req, live, promote, recover, onAct }: { game: EngineGame; seat: EngineSeat; req: BeltRequirements; live: boolean; promote?: EngineAction; recover?: EngineAction; onAct: (action: EngineAction) => void }) {
  const stripes = stripeStatus(game, seat, Boolean(recover));
  const belts = game.definition.progression.belts;
  const road = beltRoad(game, seat);
  const promoted = promotionThisTurn(game, seat);
  const next = road.find((stop) => stop.state === "next") ?? null;
  // What a promotion pays in Combos: the rules' draft (engine comboLearningRules), never a fixed card.
  const comboReward = promotionComboReward(game);
  return <section className="ascend-belt belt-panel">
    {promoted && <div className="belt-receipt" role="status"><span className="belt-receipt-stamp" aria-hidden="true">CERTIFIED</span><span className="eyebrow">Promotion filed</span><b>{promoted.name} Belt</b><BeltPayout stop={promoted} fighter={seat.character.name} gained /></div>}
    <span className="eyebrow">Certification ledger</span><h3>{belts[seat.beltIndex].name} Belt · {seat.xp} XP</h3>
    <div className="belt-track">{belts.map((belt, index) => <span className={index <= seat.beltIndex ? "earned" : ""} key={belt.name} style={{ "--belt-rank": belt.color } as CSSProperties} title={`${belt.name} Belt · ${belt.xp} XP · ${belt.exam.title}`}>{belt.name.slice(0, 1)}</span>)}</div>
    {req.next ? <div className={`belt-checklist${req.ready ? " is-ready" : ""}`} role="group" aria-label={`Requirements for ${req.next.name} Belt`}>
      <header><span>Next: {req.next.name} Belt</span></header>
      {next && <div className="belt-payout-next"><span className="eyebrow">What {next.name} Belt pays</span><BeltPayout stop={next} fighter={seat.character.name} />{comboReward && <p className="belt-combo-reward"><span className="belt-payout-mark" aria-hidden="true">∞</span><span>{comboReward}</span></p>}</div>}
      <ul>
        <li className={req.xp.met ? "is-met" : ""}><i aria-hidden="true">{req.xp.met ? "✓" : ""}</i><div><b>{req.xp.have} of {req.xp.need} XP</b><small>{req.xp.met ? "Enough XP." : `${req.xp.need - req.xp.have} more to go. Each Honor, card effects and knockouts pay XP.`}</small><progress max={req.xp.need} value={Math.min(req.xp.have, req.xp.need)} aria-label="XP toward the next Belt" /></div></li>
        {req.exam && <li className={req.exam.done ? "is-met" : ""}><i aria-hidden="true">{req.exam.done ? "✓" : ""}</i><div><b>Exam: {req.exam.title}</b><small>{req.exam.summary}</small>
          {!req.exam.done && req.exam.steps.length > 0 && <ul className="belt-exam-steps">{req.exam.steps.map((step) => <li key={step.label} className={step.met ? "is-met" : ""}><i aria-hidden="true">{step.met ? "✓" : ""}</i>{step.label}</li>)}</ul>}
          {req.exam.done && <small>Exam passed.</small>}</div></li>}
        <li className={req.checkUsed ? "is-note" : "is-met"}><i aria-hidden="true">{req.checkUsed ? "!" : "✓"}</i><div><b>{req.checkUsed ? "Belt Check used this turn" : "Belt Check available"}</b><small>You may promote once per turn, during Ascend.</small></div></li>
      </ul>
      <p className="belt-next-step" role="status">{live ? req.nextStep : "Promotion opens during your Ascend."}</p>
      {promote && <button type="button" className="button primary belt-promote" onClick={() => onAct(promote)}>Promote to {req.next.name} Belt →</button>}
    </div> : <p className="belt-top-rank" role="status">Every available Belt has been certified.</p>}
    {stripes.enabled && <StripeRack stripes={stripes} live={live} recover={recover} onAct={onAct} />}
    <details className="belt-road">
      <summary>The road to Black Belt <small>what every promotion pays</small></summary>
      <ol>{road.map((stop) => <li key={stop.name} className={`is-${stop.state}`} style={{ "--belt-rank": stop.color } as CSSProperties}>
        <span className="belt-road-swatch" aria-hidden="true" />
        <div><b>{stop.name}</b><small>{stop.state === "earned" ? "Earned" : stop.state === "current" ? "Current" : `${stop.xp} XP`}</small></div>
        <BeltPayout stop={stop} fighter={seat.character.name} compact />
      </li>)}</ol>
    </details>
  </section>;
}

/** What one Belt pays: the perk every fighter gets, and the ability this fighter's own card unlocks there. */
function BeltPayout({ stop, fighter, gained = false, compact = false }: { stop: BeltStop; fighter: string; gained?: boolean; compact?: boolean }) {
  return <div className={`belt-payout${compact ? " is-compact" : ""}`}>
    {stop.perk && <p><span className="belt-payout-mark" aria-hidden="true">★</span><span><b>{gained ? "You gained" : "Belt perk"}</b> {stop.perk}</span></p>}
    {stop.unlock && <p className="is-unlock"><span className="belt-payout-mark" aria-hidden="true">✦</span><span><b>{gained ? `${fighter} unlocked` : `${fighter} unlocks`}{stop.unlock.name ? ` ${stop.unlock.name}` : ""}</b> {stop.unlock.text}</span></p>}
  </div>;
}

function AscendDesk({ game, view, legal, onView, onAct, onInspect, onClose, onFinish }: { game: EngineGame; view: DeskView; legal: EngineAction[]; onView: (view: DeskView) => void; onAct: (action: EngineAction) => void; onInspect: (card: MatCard) => void; onClose: () => void; onFinish: (() => void) | null }) {
  const { me: HUMAN } = useSeats();
  const human = game.players[HUMAN];
  const promote = legal.find((action) => action.type === "promote");
  const recover = legal.find((action) => action.type === "recover-training-stripe");
  const live = game.activePlayer === HUMAN && game.phase === "Ascend";
  const req = beltRequirements(game, human);
  const stripes = stripeStatus(game, human, Boolean(recover));
  const affordable = legal.filter((action) => action.type === "purchase").length;
  const [confirmFinish, setConfirmFinish] = useState(false);
  const stations = ASCEND_STATIONS;
  const stationIndex = stations.indexOf(view);
  const following = stations[stationIndex + 1];
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!promote) setConfirmFinish(false); }, [promote]);
  const stationNote = (station: DeskView) => station === "market" ? (affordable ? `${affordable} in reach` : "none in reach") : req.ready ? "Promote now!" : recover ? "heal ready" : req.checkUsed ? "check used" : req.xp.met && req.exam?.done ? "ready" : "requirements";
  const finish = () => { if (promote) setConfirmFinish(true); else onFinish?.(); };
  return <div className="ascend-desk-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section ref={dialogRef} tabIndex={-1} className={`ascend-desk paper-stack ${live ? "ascend-desk--functional" : ""}`} role="dialog" aria-modal="true" aria-labelledby="ascend-desk-title">
      <header className="ascend-desk-header">
        <div><span className="eyebrow">{live ? `Ascend review · step ${stationIndex + 1} of ${stations.length}` : "Reference desk · inspection only"}</span><h2 id="ascend-desk-title">{STATION_TITLE[view]}</h2><p>{live ? stationCoach(view, following, req, affordable, recover ? stripes.healHp : null) : "Inspect this station without advancing the turn."}</p></div>
        <div className="ascend-desk-balance"><span>Available Focus</span><b>{human.focus}</b><small>{affordable} of {game.market.length} Market cards in reach</small></div>
        <button className="modal-close" onClick={onClose} aria-label="Close Ascend Desk">×</button>
      </header>
      <nav className="ascend-desk-stations" aria-label="Ascend steps">{stations.map((station, index) => <button type="button" key={station} data-tour={`desk-tab-${station}`} className={`button ${view === station ? "primary" : "ghost"}${station === "belt" && req.ready ? " is-ready" : ""}`} aria-current={view === station ? "step" : undefined} onClick={() => onView(station)}><b aria-hidden="true">{index + 1}</b><span>{STATION_NAME[station]}</span><small>{stationNote(station)}</small></button>)}</nav>
      <div className="ascend-desk-body">
        {live && !req.ready && recover && view !== "belt" && <div className="ascend-promo-banner" role="status"><span><b>Training Stripe ready.</b> Spend it to recover {stripes.healHp} HP ({human.hp}/{human.maxHp}).</span><button type="button" className="button primary" onClick={() => onView("belt")}>Open Belt Check →</button></div>}
        {live && req.ready && view !== "belt" && <div className="ascend-promo-banner" role="status"><span><b>Promotion ready.</b> You qualify for {req.next?.name} Belt{req.next?.rewardSummary ? `: ${req.next.rewardSummary}` : "."}{promotionComboReward(game) ? ` ${promotionComboReward(game)}.` : ""}</span><button type="button" className="button primary" onClick={() => onView("belt")}>Open Belt Check →</button></div>}
        {view === "market" && <section className="ascend-market" aria-label="Shared Market">
          <header><div><span className="eyebrow">{game.market.length} live records · full cards</span><h3>Choose with the text visible</h3></div><p>Each purchase is replaced by the top Market card.{durabilityOn(game.definition) && <><br /><span className="market-wear-note"><WearGlyph />Durability: Weapons and Armor cost their Wear price.</span></>}</p></header>
          <div className="ascend-market-grid">{game.market.map((card) => { const buy = legal.find((action) => action.type === "purchase" && action.cardId === card.instanceId); return <PlayCard key={card.instanceId} card={card} price={String(game.purchaseCost(human, card))} hint={buy ? "Buy" : undefined} disabled={!buy} onClick={buy ? () => onAct(buy) : undefined} onInspect={() => onInspect(card)} />; })}</div>
        </section>}
        {view === "belt" && <BeltCheck game={game} seat={human} req={req} live={live} promote={promote} recover={recover} onAct={onAct} />}
      </div>
      {onFinish && <footer className="ascend-desk-footer">
        {confirmFinish ? <div className="ascend-finish-confirm" role="alertdialog" aria-label="Finish without promoting?"><p><b>You can still promote to {req.next?.name} Belt.</b> Finish your turn anyway?</p><div className="ascend-guide-actions"><button type="button" className="button primary" autoFocus onClick={() => { onView("belt"); setConfirmFinish(false); }}>Go to Belt Check</button><button type="button" className="button ghost" onClick={onFinish}>Finish without promoting</button></div></div>
          : <div className="ascend-guide-actions">
            {promote && view !== "belt" && <button type="button" className="button primary is-ready" onClick={() => onView("belt")}>Promote to {req.next?.name} →</button>}
            {following && <button type="button" className={promote ? "button ghost" : "button primary"} onClick={() => onView(following)}>Next: {STATION_NAME[following]} →</button>}
            <button type="button" className={following || promote ? "button ghost" : "button primary"} data-tour="desk-finish" onClick={finish}>Finish turn → Hide</button>
          </div>}
      </footer>}
    </section>
  </div>;
}

const SECONDARY_OPTION = /^(pass|skip|cancel|decline|keep)$/i;
const SECONDARY_LABEL = /^(skip|keep|leave|decline|cancel|no\b)/i;
const ZONE_LETTER: Record<string, string> = { High: "H", Mid: "M", Low: "L" };

/**
 * A decision the engine is waiting on: a centred sheet over the mat. Zones are three big buttons with their damage
 * preview; cards show as small cards; "skip / keep / cancel" options sit in a quieter row. Number keys pick an
 * option and Tab stays inside. It cannot be dismissed: the game needs an answer.
 */
function ChoiceDialog({ game, pending, zones, onChoose }: { game: EngineGame; pending: EnginePending; zones: PreviewLine["zones"] | null; onChoose: (optionId: string) => void }) {
  const { me: HUMAN } = useSeats();
  const sheetRef = useRef<HTMLElement>(null);
  const zoneChoice = pending.kind === "attack-zone";
  const best = zoneChoice ? zones?.[0]?.zone : undefined;
  const cardFor = (option: EnginePending["options"][number]) => findInstance(game, String((option as { cardId?: string }).cardId ?? option.id).replace(/^(discard|activate):/, ""));
  const secondary = pending.options.filter((option) => SECONDARY_OPTION.test(option.id) || SECONDARY_LABEL.test(option.label));
  const primary = pending.options.filter((option) => !secondary.includes(option));
  const source = typeof pending.sourceCardId === "string" ? findInstance(game, pending.sourceCardId) : null;
  // A Combo learned at a promotion or by Breakthrough is a certification moment: brass, like a reward.
  const tone = pending.kind === "denied-attack" ? "stamp" : pending.kind === "status-reward" || pending.kind.startsWith("combo-") || (pending as { characterAbility?: string }).characterAbility ? "brass" : zoneChoice ? "action" : "ink";
  useEffect(() => {
    const sheet = sheetRef.current;
    sheet?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < pending.options.length && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); onChoose([...primary, ...secondary][index].id); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps
  useSheetTabTrap(sheetRef);
  const key = (option: EnginePending["options"][number]) => [...primary, ...secondary].indexOf(option) + 1;
  return <div className="qd-choice" role="presentation">
    <section ref={sheetRef} className={`qd-choice__sheet tone-${tone}`} data-tour={`choice-${pending.kind}`} role="dialog" aria-modal="true" aria-labelledby="qd-choice-title" aria-describedby="qd-choice-prompt">
      <header className="qd-choice__head">
        {source && <span className="qd-choice__source"><img src={artistUrl(source as MatCard) ?? cardPlaceholderUrl} alt="" /></span>}
        <div><span className="qd-choice__eyebrow">Your decision{source ? ` · ${source.name}` : ""}</span><h2 id="qd-choice-title">{choiceTitle(pending)}</h2><p id="qd-choice-prompt">{choicePrompt(game, pending, HUMAN)}</p></div>
      </header>
      {zoneChoice ? <div className="qd-choice__zones">{primary.map((option) => { const damage = zones?.find((entry) => entry.zone.toLowerCase() === option.id.toLowerCase()); return <button type="button" key={option.id} className={option.id === best ? "is-best" : ""} onClick={() => onChoose(option.id)} aria-keyshortcuts={String(key(option))}>
        <b aria-hidden="true">{ZONE_LETTER[option.id] ?? option.label[0]}</b><span>{option.label}</span>{damage && <small>{damage.amount} damage if unblocked</small>}{option.id === best && <em>Best zone</em>}<kbd aria-hidden="true">{key(option)}</kbd>
      </button>; })}</div>
        : <div className={`qd-choice__options${primary.some((option) => cardFor(option)) ? " has-cards" : ""}`}>{primary.map((option) => { const card = cardFor(option); return <button type="button" key={option.id} className={card ? "is-card" : "is-text"} onClick={() => onChoose(option.id)} aria-keyshortcuts={String(key(option))}>
          {card && <span className="qd-choice__art"><CardPicture card={card} /></span>}
          <span className="qd-choice__text">{card && <span className="qd-choice__kind">{card.subtype || card.cardType}</span>}<b>{option.label}</b>{card?.rulesText && <small>{card.rulesText}</small>}</span>
          <kbd aria-hidden="true">{key(option)}</kbd>
        </button>; })}</div>}
      {secondary.length > 0 && <footer className="qd-choice__secondary">{secondary.map((option) => <button type="button" key={option.id} onClick={() => onChoose(option.id)} aria-keyshortcuts={String(key(option))}>{option.label}<kbd aria-hidden="true">{key(option)}</kbd></button>)}</footer>}
    </section>
  </div>;
}

/** The one in-match line: a speech bubble by the speaker's side for a few seconds. Never blocks input. */
function MatchCue({ said, name, side, still }: { said: { text: string; delivery: string }; name: string; side: "player" | "ai"; still: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => { const timer = window.setTimeout(() => setVisible(false), still ? 6000 : 4200); return () => window.clearTimeout(timer); }, [still]);
  if (!visible) return null;
  const note = deliveryNote(said.delivery);
  return <div className={`match-cue match-cue--${side}${note ? ` is-${note}` : ""}${still ? " is-still" : ""}`} role="status" aria-live="polite"><b>{name}</b><span>{note === "writes" ? `(writes) ${said.text}` : note === "captioned" ? `[${said.text}]` : `“${said.text}”`}</span></div>;
}

