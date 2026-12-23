// Quick Duel on the canonical engine. The engine owns every rule; this component renders its
// state with the Paper-Fu mat, offers the human seat its legal actions and choices, and lets the
// computer seat play through EngineSession. No rules live here.
import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { turnExchange } from "./turn-exchange.ts";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { openMatchReference } from "../learn/reference-links";
import { FileSheet } from "../ui/file-sheet";
import { eventIsPractice, eventOffClock, matchLabel } from "../result/match-events";
import { artistUrl, locationVariant, fighterIllustrationUrl, hasLocationBackdrop, locationBackdropUrl, locationTheme } from "../cards/card-art";
import { cardMotionDisabled } from "../cards/card-motion";
import { SceneReveal } from "../story/scene-reveal";
import { useSheetTabTrap } from "./sheet-tab-trap";
import { useCardMotion } from "../cards/use-card-motion";
import type { EngineCard } from "./clash-engine.ts";
import { sceneChangeOf, type CardNameSource } from "./session-card-name.ts";
import { useSceneRevealQueue, type QueuedReveal } from "./scene-reveal-queue.ts";
import { EngineSession, type TableOptions, type EngineAction, type EngineGame, type EnginePending, type EngineSeat, type SavedSession } from "./engine-session.ts";
import { ASCEND_STATIONS, choicePrompt, choiceTitle, draftSheet, standingOfferSheet, findInstance, incomingAttack, latestExchange, livePreviews, matPhase, type PreviewLine } from "./mat-view.ts";
import { fightLog, fightLogEntries } from "./fight-log.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { KnownCombosSheet, LoadoutPanel } from "../play/loadout-panel";
import { LiveBossRun } from "../play/boss-run-brief";
import { BEAT_GAP_MS, beatLength, botWait } from "./pose-sequence.ts";
import { beltRequirements, stripeStatus } from "../career/belt-progress.ts";
import { arenaCardDecor } from "./arena-card-fx";
import { arenaMomentsIn } from "./arena-moment";
import { foleyCuesFor, IMPACT_TICK_MS, landsOn } from "./foley-cues";
import { haptic } from "../ui/haptics.ts";
import { FaceOff } from "./face-off";
import { koStory } from "../replay/ko-story.ts";
import { MatchResult } from "../result/match-result";
import { meritSplitWords } from "../result/merit-split.ts";
import { banterMode, useMatchCue } from "./banter-runtime";
import { careerStore } from "../career/career";
import { autoMeritShareNow } from "../career/full-pay-meter";
import { useWornTitle } from "./worn-title";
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
import { PROGRAM_REVISION, PROGRAM_SOURCE, sessionProgramEntry, type ProgramSource } from "../cards/program-entry.ts";
import { MatchNotice } from "../play/retired-match-notice";
import { DUEL_SAVE_KEY } from "./auto-runner";
import { liveBout, type ReleaseMode } from "./live-bout.ts";
import { OneBoutGate } from "./live-bout-gate";
import { fileFinishedMatch, type FiledMatch } from "../result/match-filing";
import { finishedFacts, reelable } from "./auto-finished-facts";
import { AutoReelLayer } from "./auto-finished-card";
import { EventContextStrip } from "./event-context-strip";
import { playFoleyCues, setFoleySettings, useFoleySettings } from "../ui/paper-foley";
import { aimedAction, BossTelegraphStrip, equipSheetVariants } from "./boss-telegraph";
import { CharacterCard, type CharacterCardData } from "../cards/character-card";
import { CardPicture, isDigitalCard, DockRow, HabitChip, OfferChip, type DeskView, TargetChips, dockButtons, dockExtras, phaseWord, SeatContext, actionHint, answerHint, bossTitle, coachLine, dockLabel, handHeading, primaryAction, type MatCard } from "./mat-parts";
import { PhoneMat, usePhoneMat, type PhoneMatProps } from "./phone-mat";
import { useHandRaise } from "./use-hand-raise";
import { phoneDecision } from "./phone-decisions.ts";
import { brokenItems, durabilityOn, wearTableOf } from "./durability";
import { DurabilityStamp, WearTableContext } from "./durability-parts";
import { carePackageOf, carePackageOn } from "../play/care-package";
import { CarePackageNote, CarePackageReveal, CarePackageStamp } from "../play/care-package-parts";
import { firstPlayLock, handReasons } from "./why-chip.ts";
import { useLockNotice } from "./use-lock-notice";
import { HAND_WINDOWS } from "../../engine/why-not.mjs";
import { usePaperToast } from "../ui/paper-toast-context";
import { AutoButton, AutoFinishedCard, AutoLogLines, AutoSeatLayer, AutoTakeOverBar, LeaveMatSheet, useAutoSeat } from "./auto-battle-ui";
import { autoFightLog, autoStyleOf, beatAtSpeed } from "./auto-battle-controls.ts";
import "./match-hand.css";
import "./hp-bar.css";
import "./ffa-ring.css";
import "./choice-dialog.css";
import { ComboOfferSheet } from "./combo-offer-sheet";
import { comboOffersOpenAtOnce } from "../platform/local-toggle";
import "./tablet-mat.css";
import { FightLogDialog } from "./fight-log-dialog";
import { DeckRiffle, ShuffleAnnouncer } from "./deck-shuffle";
import { ShellHold, useShellOverlay } from "../shell/shell-busy-hooks";
import { domModalOpen, shellOverlayHeld } from "../shell/shell-busy";
import { currentWorldVariant } from "../story/world-state.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { findCardName, ids, vfxFor } from "./mat-vfx.ts";
import { EngineRosterRail, HudFighter, MatchCue } from "./mat-hud";
import { HandFan } from "./mat-hand-fan";
import { CombatStage, SeatPanel, type MatSprites } from "./mat-arena";
import { AscendDesk, BeltCheck } from "./mat-ascend-desk";
import { ChoiceDialog } from "./mat-choice-dialog";
import { matFilingDeps, useMatchSession, type QuickDuelStart } from "./use-match-session";
import { matHeldAfterKnockout, useMatTimers } from "./use-mat-timers";
import { MatSlotStrip } from "./mat-slot-strip";
import { PhoneDesk, type PhoneDeskProps } from "./phone-desk";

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
  onRematch: (saved: SavedSession) => void; // the finished save: a resumed bout rematches on its own setup (app/play/rematch-start.ts)
  /** Extra layers drawn over each fighter's art (lingering experimental effects). */
  seatOverlay?: (seat: EngineSeat) => ReactNode;
  /** Effects on a fighter's whole card: a class for the panel and a layer drawn over it (the experimental status-effects feature). */
  seatDecor?: (seat: EngineSeat) => { className?: string; panel?: ReactNode } | null;
  /** Change it to make the table re-read the game after an outside change (the experimental status-effects feature's console). */
  nudge?: number;
  /** Posing sprites instead of the fixed portrait (experimental fighter sprites). `pinned` holds a pose per seat id. */
  sprites?: MatSprites;
  /** The seat the mat is drawn for (0 against the computer; the seat to move in pass-and-play and postcards). */
  viewSeat?: number;
  /** The opponent's title on the HUD instead of "COMPUTER" (a friend's name). */
  opponentTitle?: string;
  /** A match between friends: no payroll, and the result names the winner instead of "you". */
  friendly?: boolean;
  /** No result certificate or payroll (a Kata Problem shows its own sheet). */
  resultless?: boolean;
  logNote?: string;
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
  /** The bout was just started over (Take over from the start): focus goes to the mat's heading after the face-off. */
  restarted?: boolean;
  /** The bout came back from the pop-up (docs/auto-battle-reel-plan.md §3.4): the seat taken over, or Auto still playing. */
  returned?: ReleaseMode;
  /** The mat opened on a bout already finished, from a "See the result" that showed how it ended: no K.O. beat. */
  arrivedFinished?: boolean;
};

export const ENGINE_DUEL_STORAGE_KEY = DUEL_SAVE_KEY;
export type { QuickDuelStart };

type QuickDuelMatProps = Omit<TableProps, "session" | "sessionKey" | "onSave"> & { start: QuickDuelStart; startKey: number; rulesVersion: string; table: TableOptions; difficulty: string };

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

/** Starts (or resumes) a Quick Duel session and keeps its save up to date (app/mat/use-match-session.ts). */
function QuickDuelMatBody({ start, startKey, rulesVersion, table, difficulty, onExit, ...props }: QuickDuelMatProps) {
  const { session, opening, restarts, save, restartBout, markUnattended, leave, removeSavedMatch } = useMatchSession(start, { rulesVersion, table, difficulty }, onExit);
  if (!session && opening.notice) {
    const { kind, kept } = opening.notice, back = { label: "Back", onClick: onExit }, remove = { label: "Remove", onClick: removeSavedMatch, ariaLabel: "Remove this saved match" };
    return <main className="page-shell shell retired-match-page">
      <MatchNotice kind={kind} actions={!kept ? [back] : kind === "retired" ? [remove] : [back, remove]} />
    </main>;
  }
  if (!session) return null;
  return <QuickDuelTable {...props} key={restarts} session={session} sessionKey={startKey + restarts} onSave={save} onExit={() => leave("abandon")}
    onRestartBout={restartBout} onUnattended={markUnattended} onHandOff={() => leave("hand-off")} onKeep={session.setup.event?.kind === "forge-draft" ? undefined : () => leave("keep")}
    restarted={restarts > 0} returned={restarts === 0 ? opening.returned : undefined} arrivedFinished={restarts === 0 && opening.arrivedFinished} />;
}

/** How long the mat holds a promotion (the BELT UP! moment) before the Upgrade desk returns. */
const PROMOTION_CEREMONY_MS = 1900;

/** The mat's heading for screen readers (focus lands here after a bout is started over). */
const matHeading = (setup: EngineSession["setup"], round: number) => `${matchLabel(setup.mode, setup.event?.kind)} mat, round ${round}`;

/** The engine-driven game mat. Exported for the experimental status-effects feature, which hosts it with the arena rule variant. */
export function QuickDuelTable({ session, sessionKey, agentName, guided, motion, onSave, onExit, onRematch, seatOverlay, seatDecor: hostDecor, nudge, sprites, viewSeat = 0, opponentTitle, friendly, autoChoice, resultless, logNote, briefing: hostBriefing, onRestartBout, onUnattended, onHandOff, onKeep, restarted, returned, arrivedFinished = false }: TableProps) {
  usePreloadInspector();
  // A mode's run context (a Story Mode run strip) rides on the match's event, so it survives a reload mid-bout.
  const game = session.game;
  const openingRound = useRef(game.round).current;
  const redo = session.setup.event?.kind === "redo";
  const eventContext = session.setup.event?.context ?? (redo ? { title: `Practice redo · round ${openingRound}`, facts: [] } : undefined);
  const briefing = hostBriefing ?? (eventContext ? <EventContextStrip context={eventContext} redo={redo} /> : undefined);
  const HUMAN = viewSeat;
  // A Free-for-All has several opponents: the big panel shows whoever is attacking you, else the fighter you target.
  const crowd = game.players.length > 2;
  const [targetPick, setTargetPick] = useState<number | null>(null);
  const living = (seat: number) => seat !== viewSeat && !game.players[seat].eliminated && game.players[seat].hp > 0;
  const declared = (game as EngineGame & { declaredAttack?: { playerId: number } | null }).declaredAttack;
  const targetSeat = targetPick !== null && living(targetPick) ? targetPick : game.players.findIndex((_, seat) => living(seat));
  const COMPUTER = !crowd ? 1 - viewSeat : declared && declared.playerId !== viewSeat && game.pendingChoice?.playerId === viewSeat ? declared.playerId : Math.max(0, targetSeat === -1 ? (viewSeat === 0 ? 1 : 0) : targetSeat);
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
  const sceneRevealState = useState<QueuedReveal<MatCard> | null>(null);
  const [sceneReveal, setSceneReveal] = sceneRevealState;
  const overlayHeld = useShellOverlay();
  const shellRef = useRef<HTMLElement>(null);
  /** When the moment on screen (a hit, a block, a K.O.) has played out; the computer waits for it before moving again. */
  const beatUntil = useRef(0);
  const seenEvents = useRef(game.events.length);
  const reducedMotion = cardMotionDisabled(motion);
  const toast = usePaperToast();
  // Durability (a house rule): which price the Market charges, the mat stamp, and break notices.
  const wearTable = wearTableOf(game.definition);
  const layout = usePhoneMat();
  const phone = layout.phone;
  const sound = useFoleySettings();
  const wornTitle = useWornTitle();
  // The Face-off plays once, before the first bell of a new two-fighter match (not on a resumed save).
  // The K.O. Comic Strip plays once when a match ends on a knockout, before the result and payroll.
  const story = useMemo(() => game.winner !== null ? koStory(game) : null, [game.winner !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  // The match's last moment (the K.O. hit) plays out on the mat before the comic, result and payroll take over.
  const [awayCard, setAwayCard] = useState(false);
  const [watching, setWatching] = useState<SavedSession | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [pastDraftTrial, setPastDraftTrial] = useState(false);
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
  const draftTrialComplete = session.setup.event?.kind === "forge-draft" && !pastDraftTrial && !over && !facingOff && !sceneReveal && !game.pendingChoice && game.activePlayer !== HUMAN && session.turnSplit(HUMAN).turns >= 2;
  const phase = matPhase(game, HUMAN);
  // While Auto plays the seat (app/mat/auto-battle-ui.tsx), nothing on the mat is the player's to answer or play.
  const autoOn = Boolean(autoStyleOf(session, HUMAN));
  const pending = !autoOn && game.pendingChoice?.playerId === HUMAN ? game.pendingChoice : null;
  const handChoice = pending && HAND_WINDOWS.includes(pending.kind) ? pending : null;
  const dialogChoice = pending && !handChoice ? pending : null;
  const legal = autoOn ? [] : session.legalFor(HUMAN);
  const pass = legal.find((action) => action.type === "pass");
  const selected = selectedId ? human.hand.find((card) => card.instanceId === selectedId) ?? null : null;
  const exchange = useMemo(() => turnExchange(latestExchange(game), game), [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const log = useMemo(() => fightLog(game, HUMAN), [tick, HUMAN]); // eslint-disable-line react-hooks/exhaustive-deps
  const handWhy = handReasons(game, HUMAN); // the why-chips, and the lock notice when a play locks cards (mat-clunky PR 3)
  useLockNotice({ hand: human.hand, why: handWhy, ownTurn: !over && !autoOn && game.activePlayer === HUMAN, acting: !game.pendingChoice, quiet: facingOff || Boolean(sceneReveal) || domModalOpen(document), tick });
  // The newest filing with its event type, so the phone mat can leave out what the arena already shows (a scene change).
  const latest = useMemo(() => { const entry = fightLogEntries(game, HUMAN, 1)[0]; return entry ? { text: entry.line, kind: entry.kind } : null; }, [tick, HUMAN]); // eslint-disable-line react-hooks/exhaustive-deps
  const incoming = incomingAttack(game, HUMAN);
  const incomingAttacker = game.pendingChoice?.playerId === HUMAN ? game.pendingChoice.attackerId ?? null
    : declared && declared.playerId !== HUMAN && game.players[declared.playerId]?.targetId === HUMAN ? declared.playerId : null;

  const afterMove = () => { onSave(session); rerender(); };
  const auto = useAutoSeat({
    session, seat: HUMAN, tick, paused: facingOff || packOpen || Boolean(sceneReveal), still: reducedMotion, player: careerStore.get().state?.profileId ?? "",
    beatLeft: () => beatUntil.current - performance.now(), gap: reducedMotion ? 0 : BEAT_GAP_MS, afterMove, root: shellRef,
    restart: friendly ? undefined : onRestartBout, onUnattended, onHandOff, returned,
    replay: () => EngineSession.restore({ ...session.save(), decisions: [] }),
  });
  // While a mat is on screen the live bout pop-up stands aside (docs/auto-battle-reel-plan.md §3.5).
  useEffect(() => {
    const bout = liveBout();
    bout.matShown(true);
    return () => bout.matShown(false);
  }, []);
  useEffect(() => { if (auto.finished) setAwayCard(true); }, [auto.finished]);
  // Take over from the start: once the first bell's face-off is over, focus goes to the mat's heading (§3.11).
  // The opening scene's reveal hands focus back to its chip when it closes, so the heading waits for it too.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingFocused = useRef(false);
  useEffect(() => {
    if (!restarted || headingFocused.current || facingOff || packOpen || sceneReveal) return;
    const timer = window.setTimeout(() => { headingFocused.current = true; headingRef.current?.focus(); }, 120);
    return () => window.clearTimeout(timer);
  }, [restarted, facingOff, packOpen, sceneReveal]);
  // A reveal or a decision sheet covers the AUTO button, so each offers "Let Auto play" itself. Auto takes the seat in
  // the style it played last; a decision waiting on the player is then Auto's to answer, with its own judgement, so the
  // bout goes on exactly as if Auto had held the seat from the start.
  const autoFromHere = auto.allowed && !autoOn && !over ? () => { setSceneReveal(null); auto.start(auto.layer.initialStyle, "play"); } : undefined;
  /** "Leave the mat": with the match still on and a save to keep, ask first (hand it to Auto, keep it, abandon). */
  const requestLeave = () => { if (onKeep && !over) setLeaveOpen(true); else onExit(); };
  const reference = onKeep && !autoOn && !over ? () => { onSave(session); openMatchReference(); } : undefined;
  useEffect(() => { if (autoOn) setSelectedId(null); }, [autoOn]);
  // Free-for-All: the fighter you target is also the one your untargeted effects name (the engine's recorded
  // "set-target" decision), so the pick is told to the engine before each of your own moves. An engine without that
  // decision refuses it and nothing changes.
  const aim = () => {
    const me = game.players[HUMAN];
    if (crowd && targetSeat >= 0 && game.activePlayer === HUMAN && !game.pendingChoice && game.winner === null && me.targetId !== targetSeat) session.act({ type: "set-target", playerId: HUMAN, targetId: targetSeat });
  };
  const act = (action: EngineAction) => { if (action.playerId === HUMAN) aim(); const sent = aimedAction(session.game, action); /* aimed where the Boss header says */ if (session.act(crowd && sent.type === "play-attack" ? { ...sent, targetId: targetSeat >= 0 ? targetSeat : COMPUTER } : sent)) { setSelectedId(null); afterMove(); } };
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

  // A Kata attempt ends before it can use the Upgrade desk.
  useEffect(() => {
    if (!resultless && phase === "player-ascend" && game.phase === "Ascend" && !autoOn) setDeskView((current) => current ?? "market");
    if (phase !== "player-ascend" || autoOn) setDeskView(null);
  }, [phase, game.phase, autoOn, resultless]); // eslint-disable-line react-hooks/exhaustive-deps

  // Combat, promotion and scene-change effects, read from the engine's event log (app/mat/use-mat-timers.ts holds them).
  const { vfx, lastBeatDone } = useMatTimers({ tick, over, still: reducedMotion, beatUntil, next: () => {
    const firstIndex = seenEvents.current;
    const fresh = game.events.slice(firstIndex);
    seenEvents.current = game.events.length;
    playFoleyCues(foleyCuesFor(fresh, HUMAN));
    // A tick under the thumb as a strike lands (guarded: never with quiet effects or reduced motion; sound and the
    // arena say it too).
    if (landsOn(fresh, HUMAN, { auto: autoOn })) haptic(IMPACT_TICK_MS);
    const broken = brokenItems(fresh).map((broke) => `${broke.player === HUMAN ? "Your" : `${game.players[broke.player]?.character.name ?? "The opponent"}'s`} ${findCardName(game, broke.card)}`);
    if (broken.length) toast({ kind: "warning", eyebrow: "Durability", title: "Snap!", message: `${broken.join(" and ")} ${broken.length === 1 ? "breaks and goes" : "break and go"} to Scrap.`, duration: 4200 });
    if (commentaryEnabled.get()) {
      const calls = commentaryFor(fresh, firstIndex, { fighter: (seat) => typeof seat === "number" ? game.players[seat]?.character.name ?? "A fighter" : "A fighter", card: (id) => typeof id === "string" ? findCardName(game, id) : "a card", hp: (seat) => typeof seat === "number" ? game.players[seat]?.hp ?? 0 : 0 });
      if (calls.length) setCommentary((current) => [...current, ...calls].slice(-80));
    }
    const moment = vfxFor(fresh, game, belts, HUMAN);
    if (!moment) return null;
    const arenaMoments = arenaMomentsIn(fresh, firstIndex);
    const full = Math.max(beatLength({ kinds: [moment.human, moment.computer], damage: moment.impact?.damage, cue: true }, reducedMotion), moment.promotion && !reducedMotion ? PROMOTION_CEREMONY_MS : 0);
    // At 2x and 4x the beats Auto watches play faster too (docs/auto-battle-plan.md §3.6).
    return { moment: { ...moment, arenaMoments }, ms: autoOn ? beatAtSpeed(full, auto.speed) : full };
  } });
  const seatDecor = hostDecor ?? ((seat: EngineSeat) => arenaCardDecor(seat.arena, vfx?.arenaMoments?.filter((moment) => moment.player === seat.id) ?? [], seat.id === HUMAN ? "right" : "left"));
  const settled = game.winner !== null && lastBeatDone && !awayCard;

  // The computer seat (and automatic Honor) moves one visible beat at a time, and never before the moment on screen
  // has played out: a hit, block or K.O. is seen whole, then a short rest, then the next move.
  // (After the effects reader below, so a beat that just started is already counted.)
  useEffect(() => {
    const wait = botWait(beatUntil.current - performance.now(), reducedMotion);
    if (sceneReveal) return;
    // A friend who is not at this device may have left standing orders for their defense windows.
    const standing = !over && game.pendingChoice && game.pendingChoice.playerId !== HUMAN && autoChoice ? autoChoice(game, game.pendingChoice) : null;
    if (standing) {
      const timer = window.setTimeout(() => { session.choose(standing); afterMove(); }, wait);
      return () => window.clearTimeout(timer);
    }
    // While Auto holds the seat it paces both seats itself (useAutoSeat).
    if (over || facingOff || packOpen || draftTrialComplete || autoOn || session.humanToAct()) return;
    const timer = window.setTimeout(() => { session.stepBots(); afterMove(); }, wait);
    return () => window.clearTimeout(timer);
  }, [tick, over, facingOff, packOpen, autoOn, draftTrialComplete, sceneReveal]); // eslint-disable-line react-hooks/exhaustive-deps

  // The fight log with Auto's plays marked, once the seat has changed hands.
  const autoLog = useMemo(() => logOpen && auto.switches.length ? autoFightLog(fightLogEntries(game, HUMAN), auto.switches, HUMAN) : null, [logOpen, tick, auto.switches, HUMAN]); // eslint-disable-line react-hooks/exhaustive-deps

  // The opening Location and every scene change take the stage once, never over Auto (scene-reveal-queue.ts).
  useSceneRevealQueue(sceneRevealState, {
    location: game.currentLocation as MatCard | null, round: game.round, tick, over, autoOn, held: facingOff || packOpen || overlayHeld,
    screenBusy: () => shellOverlayHeld() || domModalOpen(document), sceneChange: (previous) => sceneChangeOf(game as unknown as CardNameSource, previous),
  });

  useCardMotion(shellRef, { deck: ids(human.deck), hand: ids(human.hand), discard: ids(human.discard), playArea: ids(human.played), market: ids(game.market) }, motion, sessionKey);

  const handCardEnabled = (card: EngineCard) => handChoice ? handChoice.options.some((option) => option.id === card.instanceId) : !dialogChoice && Boolean(primaryAction(legal, card));
  /** Uses a hand card: answers the open window, or takes its primary legal action. */
  const commitHandCard = (card: EngineCard) => {
    if (!handCardEnabled(card)) return;
    if (handChoice) { choose(card.instanceId!); return; }
    const action = primaryAction(legal, card);
    if (!action) return;
    const variants = equipSheetVariants(legal, action);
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
  const actingSeat = game.pendingChoice?.playerId ?? game.activePlayer;
  const controller = session.controllerOf(actingSeat);
  const humanTurn = controller.kind === "person";
  const actor = humanTurn ? (opponentTitle ?? "Your opponent") : controller.kind === "auto" ? "Auto" : "The computer";
  const yourTurn = humanTurn && actingSeat === HUMAN;
  const waiting = yourTurn ? "Choose an option to continue." : `${actor} is taking their turn.`;
  const waitingForActor = humanTurn ? `Waiting for ${actor}` : game.pendingChoice ? `${actor} is deciding` : "Clipboard thinking";
  const thinking = phase === "ai-ready" && !over && !yourTurn ? waitingForActor : null;
  const coach = coachLine(game, phase, legal, selected, handChoice, waiting);
  // Live damage previews: what each playable Attack would do to the opponent, or each answer to you.
  // Computed by the engine on a private copy of the game; nothing here decides a rule.
  const previews = useMemo(() => livePreviews(game, HUMAN, targetSeat >= 0 ? targetSeat : computer.id), [tick, HUMAN, targetSeat]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedPreview = selected?.instanceId ? previews.byCard[selected.instanceId] ?? null : null;

  // The hand rests tucked low; an answer window raises it when a card can answer (app/mat/use-hand-raise.ts), and so does a selected card.
  const answering = Boolean(handChoice);
  const { handOpen, setHandOpen, hoverHand } = useHandRaise(answering && human.hand.some(handCardEnabled));
  const handRaised = !over && (handOpen || Boolean(selected));
  // Phones: the hand is a fixed tray over the page, so bring the clash, its preview and the readout into view above it
  // when a strike arrives or a card is picked. Instant under reduced motion.
  useEffect(() => {
    if (!(answering || selectedId) || !window.matchMedia("(max-width: 760px)").matches) return;
    shellRef.current?.querySelector(".combat-stage > .impact-readout")?.scrollIntoView({ block: "nearest", behavior: reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [answering, selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleHand = () => { if (handRaised) setSelectedId(null); setHandOpen(!handRaised); };
  const offerSheet = standingOfferSheet(game, legal);
  const offerSheetOpen = offerOpen && offerSheet !== null;
  const modalOpen = Boolean(deskView || dialogChoice || equipChoices || inspected || logOpen || leaveOpen || offerSheetOpen);
  useEffect(() => {
    if (modalOpen || (!selectedId && !handOpen)) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || (event.target instanceof Element && event.target.closest("dialog[open]"))) return;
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
    tour: FIRST_MATCH_TOUR, active: orienting, done: over, fold: true,
    facts: orienting ? matTourFacts(game, HUMAN, { standingCardId: selectedId, deskOpen: Boolean(deskView) }) : null,
    onEnd: (status) => { if (status === "skipped") skipOrientation(); },
  });
  const touring = tour.view.status === "running" || tour.view.status === "outro";
  const tourStep = tour.view.status === "running" && !tour.view.step.waiting ? tour.view.step : null;
  // A step that lights a hand card raises the hand so the card is in reach.
  useEffect(() => { if (tourStep?.targets.some((target) => target.tour === "hand-card")) setHandOpen(true); }, [tourStep?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedUse = selected && handCardEnabled(selected) ? selected : null;
  const dockState = { game, phase, human, legal, selected, selectedUse, handChoice, takeTheHit: previews.takeTheHit, act, choose, deskAct, commit: commitHandCard, select: (card: EngineCard) => setSelectedId(card.instanceId!), deselect: () => setSelectedId(null), openDesk: (view: "market" | "belt") => setDeskView((current) => current ?? view), stripeHeal: () => stripeStatus(game, human, true).healHp, findCard: (id: string) => findInstance(game, id), openOffer: () => setOfferOpen(true) };
  const buttons = dockButtons(dockState);
  const extras = dockExtras(dockState);
  /** The Upgrade desk as the phone shows it; the Combo and Belt steps are the table's own stations. */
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
  /** What the mat's plug-in slots (app/mat/mat-slots.ts) are given on both layouts. */
  const slotProps = { session, game, seat: HUMAN, still: reducedMotion, tick, act };
  const bossProgress = !over && computer.isBoss ? <LiveBossRun game={game} setup={session.setup} human={HUMAN} /> : null;
  const phoneProps: PhoneMatProps = {
    briefing: briefing || bossProgress ? <>{briefing}{bossProgress}</> : undefined,
    telegraph: computer.isBoss && !over ? <BossTelegraphStrip game={game} tick={tick} still={reducedMotion} compact /> : null,
    game, me: human, them: computer, phase, over, still: reducedMotion,
    names: { me: agentName, meKicker: friendly ? undefined : wornTitle !== "Field Agent" ? wornTitle : undefined, them: computer.isBoss ? "Boss" : opponentTitle ?? (crowd ? "Target" : "Computer"), themKicker: opponentTitle ? "Opponent" : undefined },
    crowd: { on: crowd, selected: targetSeat, attacker: incomingAttacker, target: setTargetPick },
    hand: { cards: human.hand, selectedId, select: setSelectedId, enabled: handCardEnabled, hint: (card) => handChoice ? answerHint(handChoice) : actionHint(primaryAction(legal, card)), action: (card) => handChoice ? null : primaryAction(legal, card)?.type ?? null, preview: (card) => card.instanceId && handCardEnabled(card) ? previews.byCard[card.instanceId] ?? null : null, play: commitHandCard, answering: handChoice?.kind ?? null, heading: handHeading(game, phase, handChoice, human) },
    dock: {
      decision: phoneDecision({ game, phase, viewer: HUMAN, actor: yourTurn ? "Your fighter" : actor,
        ownsDecision: yourTurn, pending: game.pendingChoice, selectedName: selectedUse?.name ?? null, selectedAction: selectedUse ? primaryAction(legal, selectedUse)?.type ?? null : null, selectedPreview: Boolean(selectedUse?.instanceId && previews.byCard[selectedUse.instanceId]), damage: previews.takeTheHit, lock: legal.some((action) => action.cardId) ? null : firstPlayLock(human.hand, handWhy) }),
      buttons, extras, tags: legal.filter((action) => action.type === "tag"), tag: act,
    },
    arena: { incoming, exchange, latest, coach: guided ? coach : null, takeTheHit: previews.takeTheHit, thinking, vfx, location: currentLocation },
    open: { inspect: setInspected, loadout: setLoadoutSeat, combos: setCombosSeat, desk: setDeskView, log: () => setLogOpen(true), exit: requestLeave, tableLayout: () => layout.setLayout("table"), reference },
    sound: { on: sound.enabled, toggle: () => setFoleySettings({ enabled: !sound.enabled }) },
    auto,
    autoPays: !resultless && !eventOffClock(session.setup.event?.kind) && !eventIsPractice(session.setup.event?.kind),
    autoCheckpoint: game.pendingChoice ? choiceTitle(game.pendingChoice) : game.phase,
    autoMerit: auto.style ? meritSplitWords(session.turnSplit(HUMAN), autoMeritShareNow(session.setup.event?.kind)) : null,
    slots: { ...slotProps, layout: "phone" },
  };
  const pill = !over && <nav className={`qd-action-pill pill-${phase}`} aria-label="Next legal action">
    <dl className="qd-hand-counters" aria-label="Hand counters"><div><dt>Deck</dt><dd>{human.deck.length}</dd><DeckRiffle events={game.events} seat={HUMAN} still={reducedMotion} /></div><div><dt>Discard</dt><dd>{human.discard.length}</dd></div><div><dt>Attacks</dt><dd>{human.attackCount ?? 0}</dd></div><div><dt>Practice</dt><dd>{human.practiceUsed ? "Used" : "Ready"}</dd></div><div className="is-focus"><dt>Focus</dt><dd>{human.focus}</dd></div></dl>
    <p className="qd-action-pill-status"><span>{phaseWord(game, phase)}</span><b>{dockLabel(game, phase, selected, handChoice, HUMAN)}</b></p>
    <DockRow className="qd-action-pill-buttons" buttons={buttons} prefix="qd-pill" />
    {extras.answers.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Equipment and Combos you can use now">{extras.answers.map((extra) => <button type="button" onClick={extra.run} key={extra.id} title={extra.title}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
    {extras.exhausts.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Available Equipment actions">{extras.exhausts.map((extra) => <button type="button" onClick={extra.run} key={extra.id} title={extra.title}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}</div>}
    {extras.combos.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Learned Combos you can use now">{extras.combos.map((extra) => <button type="button" className="is-combo" onClick={extra.run} key={extra.id} title={extra.title} aria-label={`Use Combo: ${extra.label}. ${extra.kicker}. ${extra.warning ? `${extra.warning}. ` : ""}${extra.title ?? ""}`}><span>{extra.kicker}</span><b>{extra.label}</b>{extra.warning && <small className="combo-warning">{extra.warning}</small>}</button>)}</div>}
    {extras.offers.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Combo offer waiting">{extras.offers.map((extra) => <OfferChip key={extra.id} chip={extra} />)}</div>}
    {extras.scene.length + extras.habits.length > 0 && <div className="qd-action-pill-extras" role="group" aria-label="Other actions">{extras.scene.map((extra) => <button type="button" className="is-scene" onClick={extra.run} key={extra.id} title={extra.title} aria-label={`Use the scene: ${extra.label}. ${extra.title ?? ""}`}><span>{extra.kicker}</span><b>{extra.label}</b></button>)}{extras.habits.map((chip) => <HabitChip key={chip.id} chip={chip} />)}</div>}
    <MatSlotStrip area="actions" {...slotProps} layout="table" />
  </nav>;

  return <SeatContext.Provider value={{ me: HUMAN, them: COMPUTER }}><WearTableContext.Provider value={wearTable}><main ref={shellRef} inert={matHeldAfterKnockout({ over, lastBeatDone, awayCard })} style={{ "--reel-speed": autoOn ? auto.speed : 1 } as CSSProperties} className={`playtest-shell playtest-shell--live playtest-shell--engine mat-v3 location-${locationTheme(currentLocation)} motion-${motion}${guided ? " playtest-shell--guided" : ""}${over ? " playtest-shell--finished" : ""}${vfx?.screen === "impact" ? ` ddb-vfx-screen-impact ddb-vfx-screen-v${vfx.id % 5}` : ""}${vfx?.screen === "scene" ? " ddb-vfx-scene" : ""}${phone ? " phone-shell" : " shell"}`}><ShellHold reason="match" />
    {cue && !over && <MatchCue key={cue.id} said={cue} name={game.players.find((seat) => seat.character.catalogId === cue.speakerId)?.character.name ?? ""} side={game.players[HUMAN]?.character.catalogId === cue.speakerId ? "player" : "ai"} still={reducedMotion} />}
    {facingOff && <FaceOff left={human} right={computer} matchId={matchIdFor(session.setup)} mode={banterMode(session.setup.event)} still={reducedMotion} briefing={session.setup.event?.kind === "exam" ? session.setup.event.context : undefined} brief={orienting} onDone={() => setFacingOff(false)} />}
    {packOpen && !facingOff && <CarePackageReveal game={game} seat={HUMAN} still={reducedMotion} onDone={() => setPackOpen(false)} />}
    {sceneReveal?.showing && !over && <SceneReveal key={sceneReveal.key} card={sceneReveal.card} art={artistUrl(sceneReveal.card)} previousName={sceneReveal.leaving} round={sceneReveal.round} opening={sceneReveal.opening} targetSelector=".phone-shell .pm-location, .playtest-shell--live .combat-stage-heading > button" reducedMotion={reducedMotion} onDone={() => setSceneReveal(null)} onAuto={autoFromHere} />}
    <FileSheet open={draftTrialComplete} backCloses={false} title="Two-turn tryout complete" eyebrow="Card Forge" onClose={() => setPastDraftTrial(true)} doneLabel="Keep playing"
      foot={<button type="button" className="button primary" onClick={onExit}>Back to your draft</button>}>
      <p>Return to the builder to adjust or save your card, or keep playing this practice bout.</p>
    </FileSheet>
    {vfx && <><div className="playtest-vfx-layer" aria-hidden="true"><div className={`playtest-vfx-cue playtest-vfx-cue--combat playtest-vfx-cue--${vfx.tone}${vfx.accent ? ` arena-cue arena-cue--${vfx.accent}` : ""}`} style={{ "--cue-scale": vfx.cueScale ?? 1, "--beat-ms": `${vfx.ms ?? 1100}ms` } as CSSProperties} key={vfx.id}><strong>{vfx.cue}</strong><small>{vfx.announcement}</small></div>{vfx.promotion && <div className={`playtest-belt-promotion playtest-belt-promotion--${vfx.promotion.side === "human" ? "player" : "ai"}`} key={`promotion-${vfx.id}`}><span>{vfx.promotion.side === "human" ? "CERTIFICATION APPROVED" : "OPPONENT FILING"}</span><strong>{vfx.promotion.belt} BELT</strong><small>{vfx.promotion.previous} → {vfx.promotion.belt}</small></div>}</div><div className="playtest-vfx-announcer" role="status" aria-live="polite">{vfx.announcement}</div></>}

    <h1 ref={headingRef} className="sr-only" tabIndex={-1}>{matHeading(session.setup, game.round)}</h1>
    <ShuffleAnnouncer events={game.events} human={HUMAN} name={(seat) => game.players[seat]?.character.name ?? "The opponent"} />
    <AutoSeatLayer auto={auto} setup={session.setup} variant={phone ? "phone" : "desk"} position={{ round: game.round, fighter: human.character.name, hp: `${human.hp}/${human.maxHp}`, prompt: phase === "ai-ready" ? "The opponent moves before your next choice." : phaseWord(game, phase) }} />
    {onKeep && <LeaveMatSheet open={leaveOpen} variant={phone ? "phone" : "desk"} auto={auto} onKeep={() => { setLeaveOpen(false); onKeep(); }} onAbandon={() => { setLeaveOpen(false); onExit(); }} onClose={() => setLeaveOpen(false)} />}
    {awayCard && auto.finished && over && <AutoFinishedCard facts={finishedFacts(game, HUMAN, filed?.payroll)} placement="mat" onSee={() => { setSawEnding(true); setAwayCard(false); auto.dismissFinished(); }}
      onWatch={finished && reelable(finished) ? () => setWatching(finished) : undefined} />}
    <AutoReelLayer saved={watching} onClose={() => setWatching(null)} />
    {phone ? <PhoneMat {...phoneProps} /> : <>
      {briefing}{bossProgress}
      <header className="playtest-topbar battle-versus-hud">
        <HudFighter game={game} seat={human} side="player" title={agentName} kicker={friendly ? undefined : wornTitle} />
        <div className="versus-center"><span>ROUND</span><b>{game.round}</b>{(wearTable === "on" || assisted) && <div className="versus-wear">{wearTable === "on" && <DurabilityStamp size="sm" />}{assisted && <CarePackageStamp size="sm" />}</div>}</div>
        <HudFighter game={game} seat={computer} side="ai" title={computer.isBoss ? bossTitle(game) : opponentTitle ?? (crowd ? "TARGET" : "COMPUTER")} kicker={opponentTitle ? "OPPONENT" : undefined} />
        {/* The opponent's draw pile has no box on the table: their riffle hangs under their side of the score bar. */}
        <span className="battle-hud-deck battle-hud-deck--ai"><DeckRiffle events={game.events} seat={computer.id} size="small" still={reducedMotion} /></span>
        {/* Free-for-All: every opponent as a chip hanging under the score bar, always on screen; tap one to target it. */}
        {crowd && <TargetChips game={game} me={HUMAN} target={targetSeat} attacker={incomingAttacker} onTarget={(seat) => setTargetPick(seat)} />}
      </header>
      <MatSlotStrip area="hud" {...slotProps} layout="table" />
    </>}

    {/* The result (app/result/match-result.tsx): one short K.O. beat, then one settled sheet with one primary. The payroll,
        Incident Report, K.O. Comic and Sensei's Review open only when the player asks. */}
    {settled && !resultless && <MatchResult game={game} session={session} human={HUMAN} saved={finished} filed={filed} friendly={friendly} story={story}
      matchId={matchIdFor(session.setup)} banterMode={banterMode(session.setup.event)} personnelId={finished ? `${matchIdFor(session.setup)}:${finished.decisions.length}` : ""}
      reportable={game.players.length === 2 && session.setup.mode === "quick-duel"} reviewable={!friendly && !session.setup.position}
      arrivedFinished={sawEnding} still={reducedMotion} motion={motion}
      verdict={<>{computer.isBoss && <LiveBossRun game={game} setup={session.setup} human={HUMAN} finished />}<EventVerdict game={game} setup={session.setup} human={HUMAN} decisions={finished?.decisions.length ?? 0} assisted={session.turnSplit(HUMAN).autoTurns > 0} filed={filed} /></>}
      notes={<>{durabilityOn(game.definition) && <p className="result-house-rule"><DurabilityStamp /><span>House rule on: Weapons and Armor wore out with use, could break, and cost their Wear price.</span></p>}{carePackageOn(game.definition) && <CarePackageNote won={game.winner === HUMAN} />}</>}
      onWatch={finished && reelable(finished) ? () => setWatching(finished) : undefined} onRematch={() => onRematch(session.save())} onExit={onExit} />}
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
          {thinking && <span className="ai-thinking"><i /><i /><i /> {thinking}</span>}
        </div>
        <div className={`fighter-column fighter-column--enemy${computer.isBoss ? " fighter-column--boss" : ""}`}>{computer.roster && <EngineRosterRail seat={computer} tags={[]} />}<SeatPanel game={game} seat={computer} sprites={sprites} moment={vfx ? { id: vfx.id, zone: vfx.impact?.zone ?? null, damage: vfx.impact?.damage ?? 0, reversal: vfx.impact?.reversal ?? false } : null} impact={vfx?.impact?.side === "computer" ? vfx.impact : null} impactKey={vfx?.id} still={reducedMotion} onLoadout={() => setLoadoutSeat(computer.id)} overlay={seatOverlay?.(computer)} decor={seatDecor?.(computer)} label={computer.isBoss ? `Boss · ${bossTitle(game)}` : opponentTitle ?? "Computer"} enemy vfx={vfx?.computer} vfxVariant={vfx ? vfx.id % 5 : undefined} onInspect={setInspected} /></div>
      </section>
    </section>

    <HandFan cards={human.hand} raised={handRaised} idle={phase === "player-initiate" && !human.hand.some(handCardEnabled)} answering={handChoice?.kind ?? null} heading={autoOn ? "Auto is playing it; press a card to read it." : handHeading(game, phase, handChoice, human)} selectedId={autoOn ? auto.pickId : selectedId} auto={autoOn} enabled={handCardEnabled} hintFor={(card) => handChoice ? answerHint(handChoice) : actionHint(primaryAction(legal, card))} previewFor={(card) => card.instanceId && handCardEnabled(card) ? previews.byCard[card.instanceId] ?? null : null} onPress={autoOn ? (card) => setInspected(card as MatCard) : pressHandCard} onHover={hoverHand} onInspect={setInspected} onToggle={toggleHand}
      why={handWhy}
      pill={autoOn && !over ? <AutoTakeOverBar auto={auto} variant="desk" /> : pill} />

    {/* Mat utilities float as small chips beside the hand toggle (wide screens) or after the mat (phones). */}
    <footer className="qd-mat-utilities" aria-label="Quick Duel utilities">
      {/* W1-04: one menu holds the mat's tools, so only More and Auto share the bar's column and nothing spills over the
          phase word, the coach line, Loadout or Combos. Market is also on the Ascend dock, where it is used. */}
      <details className="qd-mat-more" ref={moreMenu}><summary>More</summary><div className="qd-mat-more__menu"><button type="button" onClick={fromMoreMenu(() => setDeskView("market"))}>Market</button>{reference && <button type="button" onClick={fromMoreMenu(reference)}>Look up a rule or card</button>}<button type="button" onClick={fromMoreMenu(() => setLogOpen(true))}>Fight log</button><button type="button" onClick={fromMoreMenu(() => setDeskView("belt"))}>Belt ledger</button><button type="button" className="qd-sound-toggle" aria-pressed={sound.enabled} title={sound.enabled ? "Sound on (Paper Foley)" : "Sound off"} onClick={() => setFoleySettings({ enabled: !sound.enabled })}><span className="qd-sound-icon" aria-hidden="true">{sound.enabled ? "♪" : "×"}</span><span className="qd-sound-label">{sound.enabled ? "Sound on" : "Sound off"}</span></button>{layout.fits && <button type="button" onClick={fromMoreMenu(() => layout.setLayout("auto"))}>Back to phone mat</button>}<button type="button" onClick={fromMoreMenu(requestLeave)} aria-haspopup={onKeep && !over ? "dialog" : undefined}>Leave the mat</button></div></details>{!over && <AutoButton auto={auto} variant="desk" />}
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
      returnFocus={() => shellRef.current?.querySelector<HTMLElement>(".pm-dock-primary, .qd-pill-primary") ?? null} coach={() => shellRef.current?.querySelector(".pm-dock-row, .pm-dock-buttons, .qd-pill-primary") ?? null} />}
    {!facingOff && !packOpen && !sceneReveal && dialogChoice && (dialogChoice.kind === "combo-draft"
      ? <ComboOfferSheet key={dialogChoice.options.map((option) => option.id).join()} sheet={draftSheet(game, dialogChoice)} eyebrow="Your decision · one free Combo" title={choiceTitle(dialogChoice)} prompt={choicePrompt(game, dialogChoice, HUMAN)} onAnswer={choose} onAuto={autoFromHere} />
      : <ChoiceDialog game={game} pending={dialogChoice} zones={zonePreview.current} onChoose={choose} onAuto={autoFromHere} />)}
    {offerSheetOpen && <ComboOfferSheet key={offerSheet.offers[0]?.instanceId} sheet={offerSheet} eyebrow="Breakthrough · offered once this match" title="Breakthrough!" prompt={`You performed the pattern of ${offerSheet.offers[0]?.name ?? "a Combo"}. Learn it free now, or close this and open the chip again before it lapses. Once it passes, it is not offered again this match.`} onAnswer={(action) => { setOfferOpen(false); act(action); }} onLater={() => setOfferOpen(false)} />}
    {logOpen && <FightLogDialog transcript={<CommentaryTranscript lines={commentary} />} onClose={() => setLogOpen(false)}>{logNote && <li>{logNote}</li>}{autoLog ? <AutoLogLines lines={autoLog} /> : log.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</FightLogDialog>}
    {inspected && <Suspense fallback={null}><CardInspector card={inspected as never} imageUrl={artistUrl(inspected) ?? cardPlaceholderUrl} face={isDigitalCard(inspected) ? <CardPicture card={inspected} lazy={false} price /> : inspected.cardType === "Character" ? <CharacterCard fighter={inspected as unknown as CharacterCardData} lazy={false} /> : undefined} edition={isDigitalCard(inspected) ? "second-printing" : undefined} {...inspectedProgram} saved={false} positionLabel="Quick Duel card" onToggleSaved={() => undefined} onClose={() => setInspected(null)} /></Suspense>}
  </main></WearTableContext.Provider></SeatContext.Provider>;
}
