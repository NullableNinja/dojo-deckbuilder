// Quick Duel on the canonical engine. The engine owns every rule; this component renders its
// state with the Paper-Fu mat, offers the human seat its legal actions and choices, and lets the
// computer seat play through EngineSession. No rules live here.
import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { turnExchange } from "./turn-exchange.ts";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { openMatchReference } from "../learn/reference-links";
import { FileSheet } from "../ui/file-sheet";
import { eventIsPractice, eventOffClock } from "../result/match-events";
import { artistUrl, fighterIllustrationUrl, locationTheme } from "../cards/card-art";
import { cardMotionDisabled } from "../cards/card-motion";
import { SceneReveal } from "../story/scene-reveal";
import { useCardMotion } from "../cards/use-card-motion";
import type { EngineCard } from "./clash-engine.ts";
import { sceneChangeOf, type CardNameSource } from "./session-card-name.ts";
import { useSceneRevealQueue, type QueuedReveal } from "./scene-reveal-queue.ts";
import { EngineSession, type TableOptions, type EngineAction, type EngineGame, type EnginePending, type EngineSeat, type SavedSession } from "./engine-session.ts";
import { choicePrompt, choiceTitle, draftSheet, standingOfferSheet, findInstance, incomingAttack, latestExchange, livePreviews, matPhase, type PreviewLine } from "./mat-view.ts";
import { fightLog, fightLogEntries } from "./fight-log.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { KnownCombosSheet, LoadoutPanel } from "../play/loadout-panel";
import { LiveBossRun } from "../play/boss-run-brief";
import { BEAT_GAP_MS } from "./pose-sequence.ts";
import { stripeStatus } from "../career/belt-progress.ts";
import { arenaCardDecor } from "./arena-card-fx";
import { FaceOff } from "./face-off";
import { koStory } from "../replay/ko-story.ts";
import { MatchResult } from "../result/match-result";
import { meritSplitWords } from "../result/merit-split.ts";
import { banterMode, useMatchCue } from "./banter-runtime";
import { careerStore, matchIdFor } from "../career/career";
import { autoMeritShareNow } from "../career/full-pay-meter";
import { useWornTitle } from "./worn-title";
import { RevealFlash } from "./reveal-flash";
import type { CommentaryLine } from "./commentary";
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
import { fileFinishedMatch, filedPersonnelId, filedResultId, type FiledMatch } from "../result/match-filing";
import { finishedFacts, reelable } from "./auto-finished-facts";
import { AutoReelLayer } from "./auto-finished-card";
import { EventContextStrip } from "./event-context-strip";
import { setFoleySettings, useFoleySettings } from "../ui/paper-foley";
import { aimedAction, BossTelegraphStrip, equipSheetVariants } from "./boss-telegraph";
import { CharacterCard, type CharacterCardData } from "../cards/character-card";
import { CardPicture, isDigitalCard, type DeskView, dockButtons, dockExtras, phaseWord, SeatContext, actionHint, answerHint, bossTitle, coachLine, handHeading, primaryAction, type MatCard } from "./mat-parts";
import { PhoneMat, usePhoneMat, type PhoneMatProps } from "./phone-mat";
import { useHandRaise } from "./use-hand-raise";
import { phoneDecision } from "./phone-decisions.ts";
import { durabilityOn, wearTableOf } from "./durability";
import { DurabilityStamp, WearTableContext } from "./durability-parts";
import { carePackageOf, carePackageOn } from "../play/care-package";
import { CarePackageNote, CarePackageReveal } from "../play/care-package-parts";
import { firstPlayLock, handReasons } from "./why-chip.ts";
import { useLockNotice } from "./use-lock-notice";
import { HAND_WINDOWS } from "../../engine/why-not.mjs";
import { usePaperToast } from "../ui/paper-toast-context";
import { AutoFinishedCard, AutoLogLines, AutoSeatLayer, AutoTakeOverBar, LeaveMatSheet, useAutoSeat } from "./auto-battle-ui";
import { autoFightLog, autoStyleOf } from "./auto-battle-controls.ts";
import "./match-hand.css";
import "./hp-bar.css";
import "./ffa-ring.css";
import "./choice-dialog.css";
import { ComboOfferSheet } from "./combo-offer-sheet";
import "./tablet-mat.css";
import { FightLogDialog } from "./fight-log-dialog";
import { ShuffleAnnouncer } from "./deck-shuffle";
import { ShellHold, useShellOverlay } from "../shell/shell-busy-hooks";
import { domModalOpen, shellOverlayHeld } from "../shell/shell-busy";
import { ids } from "./mat-vfx.ts";
import { EngineRosterRail, MatchCue } from "./mat-hud";
import { HandFan } from "./mat-hand-fan";
import { CombatStage, SeatPanel, type MatSprites } from "./mat-arena";
import { AscendDesk } from "./mat-ascend-desk";
import { DecisionSheet } from "./mat-order-sheet";
import { matFilingDeps, useMatchSession, type QuickDuelStart } from "./use-match-session";
import { matHeldAfterKnockout, useMatTimers } from "./use-mat-timers";
import { MatSlotStrip } from "./mat-slot-strip";
import { PhoneDesk } from "./phone-desk";
import { matHeading, seatsInView, stageDress, turnWords } from "./mat-table-view.ts";
import { ActionPill, BeatCue, DeskHud, EquipChoiceSheet, MatSkipLink, MatStage, MatUtilities, phoneDeskPropsFor } from "./mat-table-parts";
import { beatReader, useBotPacing, useClashInView, useComboOfferAtOnce, useEscapeLowersHand, useHeadingFocusAfterRestart, useMatFocusKeeper, usePreloadInspector, usePromotionCeremony } from "./mat-table-hooks.ts";

const CardInspector = lazyWithRetry(() => import("../cards/card-inspector").then((module) => ({ default: module.CardInspector })));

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
  const [targetPick, setTargetPick] = useState<number | null>(null);
  const { crowd, declared, targetSeat, opponent: COMPUTER } = seatsInView(game, viewSeat, targetPick);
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
  const [loadoutSeat, setLoadoutSeat] = useState<number | null>(null);
  /** The seat whose Known Combos sheet is open (from the Combos chip). */
  const [combosSeat, setCombosSeat] = useState<number | null>(null);
  const [equipChoices, setEquipChoices] = useState<EngineAction[] | null>(null);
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
  const headingRef = useMatFocusKeeper(useHeadingFocusAfterRestart(restarted, facingOff || packOpen || Boolean(sceneReveal), facingOff), (game.pendingChoice?.playerId ?? game.activePlayer) === HUMAN && !over);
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
  const { deskAct, deskAfterAnswer } = usePromotionCeremony({ session, seat: HUMAN, deskView, setDeskView, act, still: reducedMotion });
  const choose = (optionId: string) => { if (session.choose(optionId)) { setSelectedId(null); afterMove(); } };

  // Hide has exactly one legal action; take it for the player.
  useEffect(() => {
    const hide = legal.find((action) => action.type === "hide");
    if (hide && !pending) act(hide);
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!pending) deskAfterAnswer(); }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps
  useComboOfferAtOnce(standingOfferSheet(game, legal)?.offers[0]?.instanceId ?? null, () => setOfferOpen(true));

  // A Kata attempt ends before it can use the Upgrade desk.
  useEffect(() => {
    if (!resultless && phase === "player-ascend" && game.phase === "Ascend" && !autoOn) setDeskView((current) => current ?? "market");
    if (phase !== "player-ascend" || autoOn) setDeskView(null);
  }, [phase, game.phase, autoOn, resultless]); // eslint-disable-line react-hooks/exhaustive-deps

  // Combat, promotion and scene-change effects, read from the engine's event log (app/mat/use-mat-timers.ts holds them).
  const { vfx, lastBeatDone } = useMatTimers({ tick, over, still: reducedMotion, beatUntil, next: beatReader({
    game, seat: HUMAN, seenEvents, autoOn, autoSpeed: auto.speed, still: reducedMotion, toast,
    addCommentary: (calls) => setCommentary((current) => [...current, ...calls].slice(-80)),
  }) });
  const seatDecor = hostDecor ?? ((seat: EngineSeat) => arenaCardDecor(seat.arena, vfx?.arenaMoments?.filter((moment) => moment.player === seat.id) ?? [], seat.id === HUMAN ? "right" : "left"));
  const settled = game.winner !== null && lastBeatDone && !awayCard;

  useBotPacing({ session, seat: HUMAN, tick, beatUntil, still: reducedMotion, waits: { facingOff, packOpen, draftTrialComplete, autoOn, sceneReveal }, autoChoice, afterMove });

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
  const stage = stageDress(currentLocation, phone);
  const { actor, yourTurn, waiting, thinking } = turnWords(session, HUMAN, opponentTitle, phase, over);
  const coach = coachLine(game, phase, legal, selected, handChoice, waiting);
  // Live damage previews: what each playable Attack would do to the opponent, or each answer to you.
  // Computed by the engine on a private copy of the game; nothing here decides a rule.
  const previews = useMemo(() => livePreviews(game, HUMAN, targetSeat >= 0 ? targetSeat : computer.id), [tick, HUMAN, targetSeat]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedPreview = selected?.instanceId ? previews.byCard[selected.instanceId] ?? null : null;

  // The hand rests tucked low; an answer window raises it when a card can answer (app/mat/use-hand-raise.ts), and so does a selected card.
  const answering = Boolean(handChoice);
  const { handOpen, setHandOpen, hoverHand } = useHandRaise(answering && human.hand.some(handCardEnabled));
  const handRaised = !over && (handOpen || Boolean(selected));
  useClashInView(shellRef, answering, selectedId, reducedMotion);
  const toggleHand = () => { if (handRaised) setSelectedId(null); setHandOpen(!handRaised); };
  const offerSheet = standingOfferSheet(game, legal);
  const offerSheetOpen = offerOpen && offerSheet !== null;
  const modalOpen = Boolean(deskView || dialogChoice || equipChoices || inspected || logOpen || leaveOpen || offerSheetOpen);
  useEscapeLowersHand(modalOpen, selectedId, handOpen, () => setSelectedId(null), () => setHandOpen(false));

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
  const pill = !over && <ActionPill game={game} seat={HUMAN} phase={phase} selected={selected} handChoice={handChoice} buttons={buttons} extras={extras} still={reducedMotion} slots={slotProps} />;

  return <SeatContext.Provider value={{ me: HUMAN, them: COMPUTER }}><WearTableContext.Provider value={wearTable}><main ref={shellRef} inert={matHeldAfterKnockout({ over, lastBeatDone, awayCard })} style={{ "--reel-speed": autoOn ? auto.speed : 1 } as CSSProperties} className={`playtest-shell playtest-shell--live playtest-shell--engine mat-v3 location-${locationTheme(currentLocation)} motion-${motion}${guided ? " playtest-shell--guided" : ""}${over ? " playtest-shell--finished" : ""}${vfx?.screen === "impact" ? ` ddb-vfx-screen-impact ddb-vfx-screen-v${vfx.id % 5}` : ""}${vfx?.screen === "scene" ? " ddb-vfx-scene" : ""}${phone ? " phone-shell" : " shell"}`}><ShellHold reason="match" />{!phone && <MatSkipLink />}
    {cue && !over && <MatchCue key={cue.id} said={cue} name={game.players.find((seat) => seat.character.catalogId === cue.speakerId)?.character.name ?? ""} side={game.players[HUMAN]?.character.catalogId === cue.speakerId ? "player" : "ai"} still={reducedMotion} />}
    {facingOff && <FaceOff left={human} right={computer} matchId={matchIdFor(session.setup)} mode={banterMode(session.setup.event)} still={reducedMotion} briefing={session.setup.event?.kind === "exam" ? session.setup.event.context : undefined} brief={orienting} onDone={() => setFacingOff(false)} />}
    {packOpen && !facingOff && <CarePackageReveal game={game} seat={HUMAN} still={reducedMotion} onDone={() => setPackOpen(false)} />}
    {sceneReveal?.showing && !over && <SceneReveal key={sceneReveal.key} card={sceneReveal.card} art={artistUrl(sceneReveal.card)} previousName={sceneReveal.leaving} round={sceneReveal.round} opening={sceneReveal.opening} targetSelector=".phone-shell .pm-location, .playtest-shell--live .combat-stage-heading > button" reducedMotion={reducedMotion} onDone={() => setSceneReveal(null)} onAuto={autoFromHere} />}
    <FileSheet open={draftTrialComplete} backCloses={false} title="Two-turn tryout complete" eyebrow="Card Forge" onClose={() => setPastDraftTrial(true)} doneLabel="Keep playing"
      foot={<button type="button" className="button primary" onClick={onExit}>Back to your draft</button>}>
      <p>Return to the builder to adjust or save your card, or keep playing this practice bout.</p>
    </FileSheet>
    {vfx && <BeatCue vfx={vfx} />}

    <h1 ref={headingRef} className="sr-only" tabIndex={-1}>{matHeading(session.setup, game.round)}</h1>
    <ShuffleAnnouncer events={game.events} human={HUMAN} name={(seat) => game.players[seat]?.character.name ?? "The opponent"} />
    <AutoSeatLayer auto={auto} setup={session.setup} variant={phone ? "phone" : "desk"} position={{ round: game.round, fighter: human.character.name, hp: `${human.hp}/${human.maxHp}`, prompt: phase === "ai-ready" ? "The opponent moves before your next choice." : phaseWord(game, phase) }} />
    {onKeep && <LeaveMatSheet open={leaveOpen} variant={phone ? "phone" : "desk"} auto={auto} onKeep={() => { setLeaveOpen(false); onKeep(); }} onAbandon={() => { setLeaveOpen(false); onExit(); }} onClose={() => setLeaveOpen(false)} />}
    {awayCard && auto.finished && over && <AutoFinishedCard facts={finishedFacts(game, HUMAN, filed?.payroll)} placement="mat" onSee={() => { setSawEnding(true); setAwayCard(false); auto.dismissFinished(); }}
      onWatch={finished && reelable(finished) ? () => setWatching(finished) : undefined} />}
    <AutoReelLayer saved={watching} onClose={() => setWatching(null)} />
    <RevealFlash game={game} viewer={HUMAN} still={reducedMotion} hold={facingOff || packOpen || Boolean(sceneReveal) || modalOpen} />{phone ? <PhoneMat {...phoneProps} /> : <>
      {briefing}{bossProgress}
      <DeskHud game={game} seat={HUMAN} opponent={computer} agentName={agentName} kicker={friendly ? undefined : wornTitle} opponentTitle={opponentTitle} crowd={crowd} targetSeat={targetSeat}
        incomingAttacker={incomingAttacker} onTarget={(seat) => setTargetPick(seat)} wearOn={wearTable === "on"} assisted={assisted} still={reducedMotion} />
      <MatSlotStrip area="hud" {...slotProps} layout="table" />
    </>}

    {/* The result (app/result/match-result.tsx): one short K.O. beat, then one settled sheet with one primary. The payroll,
        Incident Report, K.O. Comic and Sensei's Review open only when the player asks. */}
    {settled && !resultless && <MatchResult game={game} session={session} human={HUMAN} saved={finished} filed={filed} friendly={friendly} story={story}
      matchId={matchIdFor(session.setup)} banterMode={banterMode(session.setup.event)} personnelId={finished ? filedPersonnelId(session, filed) : ""}
      reportable={game.players.length === 2 && session.setup.mode === "quick-duel"} reviewable={!friendly && !session.setup.position}
      arrivedFinished={sawEnding} still={reducedMotion} motion={motion}
      verdict={<>{computer.isBoss && <LiveBossRun game={game} setup={session.setup} human={HUMAN} finished />}<EventVerdict game={game} setup={session.setup} human={HUMAN} resultId={finished ? filedResultId(session, filed) : ""} assisted={session.turnSplit(HUMAN).autoTurns > 0} filed={filed} /></>}
      notes={<>{durabilityOn(game.definition) && <p className="result-house-rule"><DurabilityStamp /><span>House rule on: Weapons and Armor wore out with use, could break, and cost their Wear price.</span></p>}{carePackageOn(game.definition) && <CarePackageNote won={game.winner === HUMAN} />}</>}
      onWatch={finished && reelable(finished) ? () => setWatching(finished) : undefined} onRematch={() => onRematch(session.save())} onExit={onExit} />}
    {loadoutSeat !== null && <LoadoutPanel game={game} seat={game.players[loadoutSeat]} title={loadoutSeat === HUMAN ? "You" : "Opponent"} onInspect={(card) => { setLoadoutSeat(null); setInspected(card as MatCard); }} onClose={() => setLoadoutSeat(null)} />}
    {combosSeat !== null && <KnownCombosSheet game={game} seat={game.players[combosSeat]} title={combosSeat === HUMAN ? "You" : "Opponent"} onInspect={(card) => { setCombosSeat(null); setInspected(card as MatCard); }} onClose={() => setCombosSeat(null)} />}

    {!phone && <>
    <section className={`playtest-arena${stage.illustrated ? " playtest-arena--illustrated" : ""}`}>
      <MatStage dress={stage} />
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
    <MatUtilities game={game} over={over} auto={auto} sound={{ enabled: sound.enabled, toggle: () => setFoleySettings({ enabled: !sound.enabled }) }} phoneFits={layout.fits}
      openDesk={setDeskView} openLog={() => setLogOpen(true)} backToPhone={() => layout.setLayout("auto")} reference={reference} leave={requestLeave} leaveAsks={Boolean(onKeep && !over)} />
    </>}

    {deskView && phone && <PhoneDesk {...phoneDeskPropsFor({ view: deskView, game, seat: HUMAN, phase, legal, act, deskAct, setDeskView, inspect: setInspected })} />}
    {deskView && !phone && <AscendDesk game={game} view={deskView} legal={legal} onView={setDeskView} onAct={deskAct} onInspect={setInspected} onClose={() => setDeskView(null)} onFinish={pass && phase === "player-ascend" ? () => act(pass) : null} />}
    {equipChoices && <EquipChoiceSheet game={game} choices={equipChoices} onPick={(action) => { setEquipChoices(null); act(action); }} onKeep={() => setEquipChoices(null)} />}
    {orienting && <SpotlightTour view={tour.view} title={FIRST_MATCH_TOUR.title} guide={{ name: tour.guide.name, art: fighterIllustrationUrl({ name: tour.guide.art ?? tour.guide.name, catalogId: "" } as MatCard) }} still={reducedMotion}
      hold={facingOff || packOpen || Boolean(sceneReveal) || Boolean(vfx) || over} shield={Boolean(vfx) && !facingOff && !packOpen && !sceneReveal && !over} onNext={tour.next} onPause={tour.pause} onResume={tour.resume} onSkip={tour.skip} onFinish={tour.finish}
      returnFocus={() => shellRef.current?.querySelector<HTMLElement>(".pm-dock-primary, .qd-pill-primary") ?? null} coach={() => shellRef.current?.querySelector(".pm-dock-row, .pm-dock-buttons, .qd-pill-primary") ?? null} />}
    {!facingOff && !packOpen && !sceneReveal && dialogChoice && (dialogChoice.kind === "combo-draft"
      ? <ComboOfferSheet key={dialogChoice.options.map((option) => option.id).join()} sheet={draftSheet(game, dialogChoice)} eyebrow="Your decision · one free Combo" title={choiceTitle(dialogChoice)} prompt={choicePrompt(game, dialogChoice, HUMAN)} onAnswer={choose} onAuto={autoFromHere} />
      : <DecisionSheet game={game} pending={dialogChoice} zones={zonePreview.current} onChoose={choose} onAuto={autoFromHere} />)}
    {offerSheetOpen && <ComboOfferSheet key={offerSheet.offers[0]?.instanceId} sheet={offerSheet} eyebrow="Breakthrough · offered once this match" title="Breakthrough!" prompt={`You performed the pattern of ${offerSheet.offers[0]?.name ?? "a Combo"}. Learn it free now, or close this and open the chip again before it lapses. Once it passes, it is not offered again this match.`} onAnswer={(action) => { setOfferOpen(false); act(action); }} onLater={() => setOfferOpen(false)} />}
    {logOpen && <FightLogDialog transcript={<CommentaryTranscript lines={commentary} />} onClose={() => setLogOpen(false)}>{logNote && <li>{logNote}</li>}{autoLog ? <AutoLogLines lines={autoLog} /> : log.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</FightLogDialog>}
    {inspected && <Suspense fallback={null}><CardInspector card={inspected as never} imageUrl={artistUrl(inspected) ?? cardPlaceholderUrl} face={isDigitalCard(inspected) ? <CardPicture card={inspected} lazy={false} price /> : inspected.cardType === "Character" ? <CharacterCard fighter={inspected as unknown as CharacterCardData} lazy={false} /> : undefined} edition={isDigitalCard(inspected) ? "second-printing" : undefined} {...inspectedProgram} saved={false} positionLabel="Quick Duel card" host="mat" onToggleSaved={() => undefined} onClose={() => setInspected(null)} /></Suspense>}
  </main></WearTableContext.Provider></SeatContext.Provider>;
}
