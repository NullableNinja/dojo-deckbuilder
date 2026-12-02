// Quick Duel on the canonical engine. The engine owns every rule; this component renders its
// state with the Paper-Fu mat, offers the human seat its legal actions and choices, and lets the
// computer seat play through EngineSession. No rules live here.
import { createContext, Suspense, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { lazyWithRetry } from "./lazy-with-retry";
import { artistUrl, fighterIllustrationUrl, locationTheme, presentationSlug } from "./card-art";
import { cardMotionDisabled } from "./card-motion";
import { SceneReveal } from "./scene-reveal";
import { useCardMotion } from "./use-card-motion";
import { clashCardByCatalogId, type EngineCard } from "./clash-engine.ts";
import { EngineSession, newSeed, type SessionMode, type SessionSetup, type TableOptions, type EngineAction, type EngineGame, type EnginePending, type EngineSeat, type SavedSession } from "./engine-session.ts";
import { choicePrompt, choiceTitle, fightLog, findInstance, incomingAttack, latestExchange, livePreviews, matPhase, reasonLabel, seatStats, statusLabels, type Exchange, type MatPhase, type PreviewLine, type PreviewTone } from "./mat-view.ts";
import cardPlaceholderUrl from "./assets/art/card-placeholder-v2.webp";
import { PayrollDialog, PayrollSlip } from "./career-payroll";
import { LoadoutPanel } from "./loadout-panel";
import { HitFeedback, type Impact } from "./hit-feedback";
import { StampBurst, VictoryTape } from "./victory-tape";
import { FighterSprite, useFighterPose, type LivePose } from "./fighter-sprite";
import type { PoseId } from "./fighter-sprites";
import { comboRequirementText } from "./combo-engine.ts";
import { beltRequirements, stripeStatus, type BeltRequirements, type StripeStatus } from "./belt-progress.ts";
import { arenaCardDecor, arenaMomentsFor, type ArenaSeatState } from "./arena-card-fx";
import { foleyCuesFor } from "./foley-cues";
import { DailyReceipt } from "./daily-bout-ui";
import type { FriendMeta } from "./friend-duel";
import { FaceOff } from "./face-off";
import { KoComic, koStory } from "./ko-comic";
import { recordPersonnel } from "./personnel";
import { CaseVerdict } from "./case-verdict";
import { titleName, useEquipped } from "./cosmetics";
import { careerStore, economy } from "./career";
import { matchIdFor } from "./career";
import { voiceLine } from "./fighter-voices";
import { orientationFacts } from "./orientation";
import { commentaryFor, type CommentaryLine } from "./commentary";
import { CommentaryDesk, CommentaryTranscript } from "./commentary-desk";
import { IncidentReportPanel } from "./incident-report-ui";
import { SenseiReviewPanel } from "./sensei-review-ui";
import { commentaryEnabled } from "./local-toggle";
import { OrientationCoach, OrientationDiploma, useOrientation } from "./orientation-coach";
import { playFoleyCues, setFoleySettings, useFoleySettings } from "./paper-foley";
import "./quick-duel-hand.css";
import "./hp-bar.css";
import "./experiment-panel.css";
import "./choice-dialog.css";

const CardInspector = lazyWithRetry(() => import("./card-inspector").then((module) => ({ default: module.CardInspector })));

type MatCard = EngineCard & { timing?: string | null; flavorText?: string | null; details?: Record<string, string | number> };
type VfxKind = "attack" | "hit" | "block" | "ko" | "certified" | "promotion";
type Vfx = { id: number; accent?: string; human?: VfxKind; computer?: VfxKind; screen?: "impact" | "scene"; cue: string; cueScale?: number; tone: "attack" | "damage" | "block" | "certified" | "promotion" | "summary"; announcement: string; promotion?: { side: "human" | "computer"; belt: string; previous: string }; impact?: Impact };
type DeskView = "market" | "combo" | "belt";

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
  /** Answers a decision for a human seat that is not here (a postcard friend's standing orders), or null to wait. */
  autoChoice?: (game: EngineGame, pending: EnginePending) => string | null;
};

export const ENGINE_DUEL_STORAGE_KEY = "ddb-engine-duel";
/** A launch can fix the seed, table and difficulty (the Daily Bout, puzzles, Case Files); otherwise the player's settings apply. */
export type QuickDuelStart = { mode?: SessionMode; fighterId: string; opponentId: string; team?: string[]; opponentTeam?: string[]; seed?: number; table?: TableOptions; difficulty?: string; event?: SessionSetup["event"]; restore?: SavedSession; viewSeat?: number; friends?: FriendMeta; bossProfiles?: string[] } | "resume";
export type QuickDuelMatProps = Omit<TableProps, "session" | "sessionKey" | "onSave"> & { start: QuickDuelStart; startKey: number; rulesVersion: string; table: TableOptions; difficulty: string };

function readSaved(): SavedSession | null {
  try { return JSON.parse(window.localStorage.getItem(ENGINE_DUEL_STORAGE_KEY) ?? "null") as SavedSession | null; } catch { return null; }
}

function clearSaved() {
  try { window.localStorage.removeItem(ENGINE_DUEL_STORAGE_KEY); } catch { /* storage blocked: nothing was saved */ }
}

/** Starts (or resumes) a Quick Duel session and keeps its save up to date. */
export default function QuickDuelMat({ start, startKey, rulesVersion, table, difficulty, onExit, ...props }: QuickDuelMatProps) {
  const [session] = useState<EngineSession | null>(() => {
    if (start === "resume") {
      const saved = readSaved();
      return saved && saved.setup.rulesVersion === rulesVersion ? EngineSession.restore(saved) : null;
    }
    const mode = start.mode ?? "quick-duel";
    const rosters = mode === "tag-team" ? [start.team!, start.opponentTeam!] : mode === "dojo-drama" ? [start.team!] : undefined;
    return new EngineSession({ mode, seed: start.seed ?? newSeed(), fighters: rosters ? rosters.map((roster) => roster[0]) : [start.fighterId, start.opponentId], ...(rosters ? { rosters } : {}), humanSeats: [0], rulesVersion, table: start.table ?? table, difficulty: start.difficulty ?? difficulty, ...(start.event ? { event: start.event } : {}), ...(start.bossProfiles ? { bossProfiles: start.bossProfiles } : {}) });
  });
  useEffect(() => {
    if (!session) { clearSaved(); onExit(); }
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!session) return null;
  const save = (current: EngineSession) => {
    try {
      if (current.over) window.localStorage.removeItem(ENGINE_DUEL_STORAGE_KEY);
      else window.localStorage.setItem(ENGINE_DUEL_STORAGE_KEY, JSON.stringify(current.save()));
    } catch { /* storage full or blocked: the duel continues unsaved */ }
  };
  return <QuickDuelTable {...props} session={session} sessionKey={startKey} onSave={save} onExit={() => { clearSaved(); onExit(); }} />;
}

/**
 * Whose eyes the mat sees through. Seat 0 against the computer; in pass-and-play and postcard duels the seat
 * changes, so sub-components read it from context instead of assuming seat 0.
 */
const SeatContext = createContext({ me: 0, them: 1 });
const useSeats = () => useContext(SeatContext);
/** How long the mat holds a promotion (the BELT UP! moment) before the Ascend desk returns. */
const PROMOTION_CEREMONY_MS = 1900;
const IMPACT_WORDS = [
  { min: 7, scale: 1.55, words: ["HIYAH!!", "KA-BLAM!", "OVERTIME!"] },
  { min: 5, scale: 1.32, words: ["WHAM!", "KRAK!", "STAMPED!"] },
  { min: 3, scale: 1.14, words: ["POW!", "THWAP!", "FILED!"] },
  { min: 1, scale: 1, words: ["BONK!", "BOP!", "TAP!"] },
];
const PHASE_WORD: Record<MatPhase, string> = { "player-initiate": "INITIATE", "player-yell": "YELL", "player-ascend": "ASCEND", "defense-window": "REACTION", "reversal-window": "REVERSAL", "ai-ready": "OPPONENT" };
const HAND_PRIORITY = ["play-attack", "play-card", "practice", "bad-habit-focus"];
const num = (value: unknown) => Number.parseInt(String(value ?? 0), 10) || 0;
const isAttackCard = (card: EngineCard) => num(card.stats?.["Attack Power"]) > 0;
const isDefenseCard = (card: EngineCard) => num(card.stats?.Guard) > 0 && (card.subtype === "Defense" || (card as MatCard).details?.Type === "Defense");

/** The engine-driven game mat. Exported for the experimental status-effects feature, which hosts it with the arena rule variant. */
export function QuickDuelTable({ session, sessionKey, agentName, guided, motion, onSave, onExit, onRematch, seatOverlay, seatDecor: hostDecor, nudge, sprites, viewSeat = 0, opponentTitle, friendly, autoChoice, resultless }: TableProps) {
  const game = session.game;
  const HUMAN = viewSeat;
  const COMPUTER = game.players.length === 2 ? 1 - viewSeat : (viewSeat === 0 ? 1 : 0);
  // With the Status effects experiment on, fighters wear their statuses the way the experimental status-effects feature shows them.
  const statusDecor = (game as EngineGame & { statusEffectsEnabled?: boolean }).statusEffectsEnabled
    ? (seat: EngineSeat) => arenaCardDecor((seat as EngineSeat & { arena?: ArenaSeatState }).arena, arenaMomentsFor(game, seat.id), seat.id === HUMAN ? "right" : "left")
    : undefined;
  const seatDecor = hostDecor ?? statusDecor;
  const experimentsOn = (((game as unknown as { setup?: unknown }).setup as { table?: { experiments?: { modules: string[] } } }).table?.experiments?.modules ?? []).length;
  if (import.meta.env.DEV) (window as unknown as { __ddbSession?: EngineSession }).__ddbSession = session;
  const [tick, setTick] = useState(0);
  const rerender = () => setTick((value) => value + 1);
  useEffect(() => { if (nudge) rerender(); }, [nudge]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deskView, setDeskView] = useState<DeskView | null>(null);
  const [inspected, setInspected] = useState<MatCard | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [payrollOpen, setPayrollOpen] = useState(true);
  const [loadoutSeat, setLoadoutSeat] = useState<number | null>(null);
  const [equipChoices, setEquipChoices] = useState<EngineAction[] | null>(null);
  const [vfx, setVfx] = useState<Vfx | null>(null);
  const [sceneReveal, setSceneReveal] = useState<{ key: number; card: MatCard; previous: string | null; opening: boolean } | null>(null);
  const shellRef = useRef<HTMLElement>(null);
  const vfxSerial = useRef(0);
  const seenEvents = useRef(game.events.length);
  const seenLocation = useRef<string | null>(null);
  const reducedMotion = cardMotionDisabled(motion);
  const sound = useFoleySettings();
  const cosmetics = useEquipped();
  const wornTitle = titleName(cosmetics, economy.levelFor(careerStore.get().state?.merit ?? 0));
  // The Face-off plays once, before the first bell of a new two-fighter match (not on a resumed save).
  // The K.O. Comic Strip plays once when a match ends on a knockout, before the result and payroll.
  const story = useMemo(() => game.winner !== null ? koStory(game) : null, [game.winner !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const [comicDone, setComicDone] = useState(false);
  const comicOpen = Boolean(story) && !comicDone && !resultless;
  const [facingOff, setFacingOff] = useState(() => game.players.length === 2 && session.decisions.length === 0 && game.round === 1 && game.winner === null);
  // The finished match as setup + decisions, taken once, for the Incident Report and the replay archive.
  const finished = useMemo(() => game.winner !== null ? session.save() : null, [game.winner !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  // Personnel Files: every finished match against the computer is filed under the fighter you played.
  useEffect(() => {
    if (!finished || friendly || session.setup.position || session.setup.humanSeats.length !== 1) return;
    recordPersonnel({ id: `${matchIdFor(session.setup)}:${finished.decisions.length}`, saved: finished, events: game.events, winner: game.winner, rounds: game.round, seat: HUMAN, at: new Date().toISOString() });
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  const commentaryOn = commentaryEnabled.use();
  const [commentary, setCommentary] = useState<CommentaryLine[]>([]);

  const human = game.players[HUMAN];
  const computer = game.players[COMPUTER];
  const belts = game.definition.progression.belts;
  const over = game.winner !== null;
  const phase = matPhase(game, HUMAN);
  const pending = game.pendingChoice?.playerId === HUMAN ? game.pendingChoice : null;
  const handChoice = pending && ["defense", "reaction", "reversal"].includes(pending.kind) ? pending : null;
  const dialogChoice = pending && !handChoice ? pending : null;
  const legal = session.legalFor(HUMAN);
  const pass = legal.find((action) => action.type === "pass");
  const selected = selectedId ? human.hand.find((card) => card.instanceId === selectedId) ?? null : null;
  const selectedAttack = selected ? legal.find((action) => action.type === "play-attack" && action.cardId === selected.instanceId) ?? null : null;
  const exchange = useMemo(() => latestExchange(game), [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const log = useMemo(() => fightLog(game, HUMAN), [tick, HUMAN]); // eslint-disable-line react-hooks/exhaustive-deps
  const incoming = incomingAttack(game, HUMAN);

  const afterMove = () => { onSave(session); rerender(); };
  const act = (action: EngineAction) => { if (session.act(action)) { setSelectedId(null); afterMove(); } };
  // A promotion is a moment: the desk steps aside so the mat's promotion (and the fighter's Belt Up pose) is seen,
  // then the desk returns on the Market so the rest of Ascend (and any Focus the Belt granted) is still spent.
  const ceremony = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(ceremony.current), []);
  const deskAct = (action: EngineAction) => {
    act(action);
    if (action.type !== "promote") return;
    setDeskView(null);
    window.clearTimeout(ceremony.current);
    ceremony.current = window.setTimeout(() => {
      if (game.phase === "Ascend" && game.activePlayer === HUMAN && game.winner === null) setDeskView((current) => current ?? "market");
    }, reducedMotion ? 400 : PROMOTION_CEREMONY_MS);
  };
  const choose = (optionId: string) => { if (session.choose(optionId)) { setSelectedId(null); afterMove(); } };

  // The computer seat (and automatic Honor) moves one visible beat at a time.
  useEffect(() => {
    // A friend who is not at this device may have left standing orders for their defense windows.
    const standing = !over && game.pendingChoice && game.pendingChoice.playerId !== HUMAN && autoChoice ? autoChoice(game, game.pendingChoice) : null;
    if (standing) {
      const timer = window.setTimeout(() => { session.choose(standing); afterMove(); }, reducedMotion ? 150 : 650);
      return () => window.clearTimeout(timer);
    }
    if (over || facingOff || session.humanToAct()) return;
    const timer = window.setTimeout(() => { session.stepBots(); afterMove(); }, reducedMotion ? 150 : 650);
    return () => window.clearTimeout(timer);
  }, [tick, over, facingOff]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hide has exactly one legal action; take it for the player.
  useEffect(() => {
    const hide = legal.find((action) => action.type === "hide");
    if (hide && !pending) act(hide);
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The Ascend desk opens on its own when the player's Ascend begins.
  useEffect(() => {
    // Open on the Belt step when a promotion is already available, otherwise on the Market.
    // Always open on the Market (step 1): a ready promotion shows as a banner there, so shopping is never skipped.
    if (phase === "player-ascend" && game.phase === "Ascend") setDeskView((current) => current ?? "market");
    if (phase !== "player-ascend") setDeskView(null);
  }, [phase, game.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Combat, promotion and scene-change effects, read from the engine's event log.
  useEffect(() => {
    const firstIndex = seenEvents.current;
    const fresh = game.events.slice(firstIndex);
    seenEvents.current = game.events.length;
    playFoleyCues(foleyCuesFor(fresh, HUMAN));
    if (commentaryEnabled.get()) {
      const calls = commentaryFor(fresh, firstIndex, { fighter: (seat) => typeof seat === "number" ? game.players[seat]?.character.name ?? "A fighter" : "A fighter", card: (id) => typeof id === "string" ? findCardName(game, id) : "a card", hp: (seat) => typeof seat === "number" ? game.players[seat]?.hp ?? 0 : 0 });
      if (calls.length) setCommentary((current) => [...current, ...calls].slice(-80));
    }
    const next = vfxFor(fresh, game, belts, HUMAN);
    if (!next) return;
    const id = ++vfxSerial.current;
    setVfx({ id, ...next });
    const timer = window.setTimeout(() => setVfx((current) => current?.id === id ? null : current), next.promotion ? PROMOTION_CEREMONY_MS : 1100);
    return () => window.clearTimeout(timer);
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The opening Location and every scene change take the stage once.
  useEffect(() => {
    const location = game.currentLocation as MatCard | null;
    if (!location || over || seenLocation.current === location.catalogId) return;
    const previous = seenLocation.current;
    seenLocation.current = location.catalogId;
    setSceneReveal({ key: Date.now(), card: location, previous: previous ? findName(game, previous) : null, opening: previous === null });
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
  const equipmentActions = legal.filter((action) => action.type === "activate-equipment");
  const currentLocation = game.currentLocation as MatCard | null;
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
    if (!(answering || selectedId) || !window.matchMedia("(max-width: 860px)").matches) return;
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
  const modalOpen = Boolean(deskView || dialogChoice || equipChoices || inspected || logOpen);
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

  // Orientation Day: the Officer's lesson for this moment, read from the table (app/orientation.ts).
  const orienting = session.setup.event?.kind === "orientation";
  const orientation = useOrientation(orienting ? orientationFacts({ phase, round: game.round, over, legal, pendingKind: pending?.kind ?? null, human, canPromote: phase === "player-ascend" && game.canPromote(human), promotions: game.events.filter((event) => event.type === "promotion" && event.player === HUMAN).length }) : null);
  const lesson = orientation.lesson;

  const selectedUse = selected && handCardEnabled(selected) ? selected : null;
  const promoteAction = phase === "player-ascend" ? legal.find((action) => action.type === "promote") : undefined;
  const recoverAction = phase === "player-ascend" ? legal.find((action) => action.type === "recover-training-stripe") : undefined;
  const passLabel = handChoice ? (handChoice.kind === "defense" ? "Take the hit" : handChoice.kind === "reversal" ? "Decline Reversal" : "No Reaction") : null;
  const pill = !over && <nav className={`qd-action-pill pill-${phase}`} aria-label="Next legal action">
    <dl className="qd-hand-counters" aria-label="Hand counters"><div><dt>Deck</dt><dd>{human.deck.length}</dd></div><div><dt>Discard</dt><dd>{human.discard.length}</dd></div><div><dt>Attacks</dt><dd>{human.attackCount ?? 0}</dd></div><div><dt>Practice</dt><dd>{human.practiceUsed ? "Used" : "Ready"}</dd></div><div className="is-focus"><dt>Focus</dt><dd>{human.focus}</dd></div></dl>
    <p className="qd-action-pill-status"><span>{PHASE_WORD[phase]}</span><b>{dockLabel(game, phase, selected, handChoice, HUMAN)}</b></p>
    <div className="qd-action-pill-buttons">
      {selectedUse && <button type="button" className="qd-pill-primary" onClick={() => commitHandCard(selectedUse)}>{useLabel(selectedUse, handChoice, primaryAction(legal, selectedUse))}</button>}
      {phase === "player-initiate" && pass && <button type="button" className={selectedUse ? "qd-pill-secondary" : "qd-pill-primary"} onClick={() => act(pass)}>Proceed to Yell →</button>}
      {phase === "player-yell" && pass && <button type="button" className={selectedUse ? "qd-pill-secondary" : "qd-pill-primary"} onClick={() => act(pass)}>{selectedUse ? "Skip · Ascend" : "Proceed to Ascend →"}</button>}
      {phase === "player-ascend" && <>{recoverAction && !promoteAction && <button type="button" className="qd-pill-secondary is-stripe" onClick={() => act(recoverAction)}>Spend Stripe · +{stripeStatus(game, human, true).healHp} HP</button>}{promoteAction && <button type="button" className="qd-pill-primary is-promote" onClick={() => act(promoteAction)}>Promote to {game.definition.progression.belts[human.beltIndex + 1]?.name} Belt →</button>}<button type="button" className="qd-pill-secondary" onClick={() => setDeskView(deskView ?? (promoteAction ? "belt" : "market"))}>Ascend desk</button>{pass && <button type="button" className={selectedUse || promoteAction ? "qd-pill-secondary" : "qd-pill-primary"} onClick={() => act(pass)}>Finish turn → Hide</button>}</>}
      {passLabel && <button type="button" className={`${selectedUse ? "qd-pill-secondary" : "qd-pill-primary"}${previews.takeTheHit ? " has-preview" : ""}`} onClick={() => choose("pass")}>{passLabel}{previews.takeTheHit && <small className={previewClass(previews.takeTheHit)}><i aria-hidden="true">{PREVIEW_ICON[previews.takeTheHit.tone]}</i>{previews.takeTheHit.headline}{previews.takeTheHit.hpAfter !== null ? ` → HP ${previews.takeTheHit.hpAfter}` : ""}</small>}</button>}
      {selected && <button type="button" className="qd-pill-cancel" onClick={() => setSelectedId(null)} aria-label={`Put ${selected.name} back in your hand`} title="Put it back (Esc)">×</button>}
    </div>
    {handChoice && handChoice.options.some((option) => option.id.startsWith("activate:")) && <div className="qd-action-pill-extras" aria-label="Equipment you can use now">{handChoice.options.filter((option) => option.id.startsWith("activate:")).map((option) => { const item = findInstance(game, option.id.slice("activate:".length)); return <button type="button" onClick={() => choose(option.id)} key={option.id} title={item?.rulesText ?? undefined}><span>Equipment</span><b>{option.label}</b></button>; })}</div>}
    {equipmentActions.length > 0 && <div className="qd-action-pill-extras" aria-label="Available Equipment actions">{equipmentActions.map((action) => { const item = findInstance(game, action.cardId!); return <button type="button" onClick={() => act(action)} key={action.cardId} title={item?.rulesText ?? undefined}><span>Exhaust</span><b>{item?.name ?? "Equipment"}</b></button>; })}</div>}
  </nav>;

  return <SeatContext.Provider value={{ me: HUMAN, them: COMPUTER }}><main ref={shellRef} data-orientation-target={lesson?.target} className={`playtest-shell playtest-shell--live playtest-shell--engine mat-v3 location-${locationTheme(currentLocation)} motion-${motion}${guided ? " playtest-shell--guided" : ""}${over ? " playtest-shell--finished" : ""}${vfx?.screen === "impact" ? ` ddb-vfx-screen-impact ddb-vfx-screen-v${vfx.id % 5}` : ""}${vfx?.screen === "scene" ? " ddb-vfx-scene" : ""} shell`}>
    {facingOff && <FaceOff left={human} right={computer} seed={session.setup.seed} still={reducedMotion} onDone={() => setFacingOff(false)} />}
    {sceneReveal && !over && !facingOff && <SceneReveal key={sceneReveal.key} card={sceneReveal.card} art={artistUrl(sceneReveal.card)} previousName={sceneReveal.previous} round={game.round} opening={sceneReveal.opening} targetSelector=".playtest-shell--live .combat-stage-heading > button" reducedMotion={reducedMotion} onDone={() => setSceneReveal(null)} />}
    {vfx && <><div className="playtest-vfx-layer" aria-hidden="true"><div className={`playtest-vfx-cue playtest-vfx-cue--combat playtest-vfx-cue--${vfx.tone}${vfx.accent ? ` arena-cue arena-cue--${vfx.accent}` : ""}`} style={{ "--cue-scale": vfx.cueScale ?? 1 } as CSSProperties} key={vfx.id}><strong>{vfx.cue}</strong><small>{vfx.announcement}</small></div>{vfx.promotion && <div className={`playtest-belt-promotion playtest-belt-promotion--${vfx.promotion.side === "human" ? "player" : "ai"}`} key={`promotion-${vfx.id}`}><span>{vfx.promotion.side === "human" ? "CERTIFICATION APPROVED" : "OPPONENT FILING"}</span><strong>{vfx.promotion.belt} BELT</strong><small>{vfx.promotion.previous} → {vfx.promotion.belt}</small></div>}</div><div className="playtest-vfx-announcer" role="status" aria-live="polite">{vfx.announcement}</div></>}

    <header className="playtest-topbar battle-versus-hud">
      <HudFighter seat={human} side="player" title={agentName} kicker={friendly ? undefined : wornTitle} />
      <div className="versus-center" aria-label={`Round ${game.round}`}><span>ROUND</span><b>{game.round}</b>{experimentsOn > 0 && <em className="versus-experiments" title="Experimental updates are on for this match (set in the match setup)">TEST RULES · {experimentsOn}</em>}</div>
      <HudFighter seat={computer} side="ai" title={computer.isBoss ? bossTitle(game) : opponentTitle ?? "COMPUTER"} kicker={opponentTitle ? "OPPONENT" : undefined} />
    </header>

    {comicOpen && story && <KoComic game={game} story={story} still={reducedMotion} onDone={() => setComicDone(true)} />}
    {over && !resultless && !comicOpen && <ResultCertificate game={game} friendly={friendly} report={finished && game.players.length === 2 && session.setup.mode === "quick-duel" ? <><IncidentReportPanel saved={finished} labels={game.players.map((seat) => seat.character.name)} />{!friendly && !session.setup.position && <SenseiReviewPanel saved={finished} />}</> : null} addendum={session.setup.event?.kind === "daily" ? <DailyReceipt game={game} setup={session.setup} /> : orienting ? <OrientationDiploma won={game.winner === HUMAN} /> : session.setup.event?.kind === "case" && session.setup.event.id ? <CaseVerdict game={game} caseId={session.setup.event.id} won={game.winner === HUMAN} /> : null} payroll={<button type="button" className="button ghost result-payroll-reopen" onClick={() => setPayrollOpen(true)}>View this match's payroll</button>} onRematch={onRematch} onExit={onExit} />}
    {loadoutSeat !== null && <LoadoutPanel game={game} seat={game.players[loadoutSeat]} title={loadoutSeat === HUMAN ? "You" : "Opponent"} onInspect={(card) => { setLoadoutSeat(null); setInspected(card as MatCard); }} onClose={() => setLoadoutSeat(null)} />}
    {over && !friendly && !resultless && !comicOpen && <PayrollDialog open={payrollOpen} onClose={() => setPayrollOpen(false)} delay={reducedMotion ? 300 : 1900}><PayrollSlip session={session} motion={motion} startDelay={500} /></PayrollDialog>}

    <section className="playtest-arena">
      <div className="mat-stage" aria-hidden="true">{currentLocation && artistUrl(currentLocation) && <img src={artistUrl(currentLocation)} alt="" decoding="async" />}<span className="mat-stage-burst" /><span className="mat-stage-curtain mat-stage-curtain--left" /><span className="mat-stage-curtain mat-stage-curtain--right" /><span className="mat-stage-floor" /></div>
      <section className="playtest-table">
        <div className="fighter-column fighter-column--player">{human.roster && <EngineRosterRail seat={human} tags={legal.filter((action) => action.type === "tag")} onTag={act} />}<SeatPanel game={game} seat={human} sprites={sprites} moment={vfx ? { id: vfx.id, zone: vfx.impact?.zone ?? null, damage: vfx.impact?.damage ?? 0, reversal: vfx.impact?.reversal ?? false } : null} impact={vfx?.impact?.side === "human" ? vfx.impact : null} impactKey={vfx?.id} still={reducedMotion} onLoadout={() => setLoadoutSeat(human.id)} overlay={seatOverlay?.(human)} decor={seatDecor?.(human)} label="You" vfx={vfx?.human} vfxVariant={vfx ? vfx.id % 5 : undefined} onInspect={setInspected} onOpenCombo={() => setDeskView("combo")} /></div>
        <div className="combat-stage-column">
          <CombatStage game={game} phase={phase} location={currentLocation} selected={selected} incoming={incoming} exchange={exchange} log={log} coach={guided ? coach : null} preview={selectedPreview} takeTheHit={previews.takeTheHit} onInspect={setInspected} onDropCard={(instanceId) => { const card = human.hand.find((entry) => entry.instanceId === instanceId); if (card) commitHandCard(card); }} />
          {commentaryOn && <CommentaryDesk lines={lesson ? [] : commentary} still={reducedMotion} />}
          {phase === "ai-ready" && !over && <span className="ai-thinking"><i /><i /><i /> {game.pendingChoice ? "Computer is deciding" : "Clipboard thinking"}</span>}
        </div>
        <div className={`fighter-column fighter-column--enemy${computer.isBoss ? " fighter-column--boss" : ""}`}>{computer.roster && <EngineRosterRail seat={computer} tags={[]} />}<SeatPanel game={game} seat={computer} sprites={sprites} moment={vfx ? { id: vfx.id, zone: vfx.impact?.zone ?? null, damage: vfx.impact?.damage ?? 0, reversal: vfx.impact?.reversal ?? false } : null} impact={vfx?.impact?.side === "computer" ? vfx.impact : null} impactKey={vfx?.id} still={reducedMotion} onLoadout={() => setLoadoutSeat(computer.id)} overlay={seatOverlay?.(computer)} decor={seatDecor?.(computer)} label={computer.isBoss ? `Boss · ${bossTitle(game)}` : "Computer"} enemy vfx={vfx?.computer} vfxVariant={vfx ? vfx.id % 5 : undefined} onInspect={setInspected} /></div>
      </section>
    </section>

    <HandFan cards={human.hand} raised={handRaised} idle={phase === "player-initiate" && !human.hand.some(handCardEnabled)} answering={handChoice?.kind ?? null} heading={handHeading(game, phase, handChoice, human)} selectedId={selectedId} enabled={handCardEnabled} hintFor={(card) => handChoice ? answerHint(handChoice) : actionHint(primaryAction(legal, card))} previewFor={(card) => card.instanceId && handCardEnabled(card) ? previews.byCard[card.instanceId] ?? null : null} onPress={pressHandCard} onHover={hoverHand} onInspect={setInspected} onToggle={toggleHand}
      pill={pill} />

    {/* Mat utilities float as small chips beside the hand toggle (wide screens) or after the mat (phones). */}
    <footer className="qd-mat-utilities" aria-label="Quick Duel utilities">
      <button type="button" onClick={() => setLogOpen(true)}>Fight log</button><button type="button" onClick={() => setDeskView("market")}>Market</button><button type="button" onClick={() => setDeskView("belt")}>Belt ledger</button><button type="button" onClick={onExit}>Leave the mat</button><button type="button" className="qd-sound-toggle" aria-pressed={sound.enabled} title={sound.enabled ? "Sound on (Paper Foley)" : "Sound off"} onClick={() => setFoleySettings({ enabled: !sound.enabled })}><span className="qd-sound-icon" aria-hidden="true">{sound.enabled ? "♪" : "×"}</span><span className="qd-sound-label">{sound.enabled ? "Sound on" : "Sound off"}</span></button>
      <span className="qd-mat-rules">Rules {game.definition.rulesVersion} · engine</span>
    </footer>

    {deskView && <AscendDesk game={game} view={deskView} legal={legal} note={lesson ? <OrientationCoach key={lesson.id} inline lesson={lesson} progress={orientation.progress} onDismiss={() => orientation.dismiss(lesson.id)} onSkip={orientation.skip} /> : null} onView={setDeskView} onAct={deskAct} onInspect={setInspected} onClose={() => setDeskView(null)} onFinish={pass && phase === "player-ascend" ? () => act(pass) : null} />}
    {equipChoices && <div className="qd-choice" role="presentation"><section className="qd-choice__sheet tone-action" role="dialog" aria-modal="true" aria-labelledby="equip-choice-title" aria-describedby="equip-choice-prompt">
      <header className="qd-choice__head"><div><span className="qd-choice__eyebrow">Two Hands, no more</span><h2 id="equip-choice-title">Make room for {findInstance(game, equipChoices[0].cardId!)?.name}</h2><p id="equip-choice-prompt">Your Hands are full. Equipping this Weapon discards {equipChoices.length > 1 ? "the Weapon you choose" : "the Weapon below"} first.</p></div></header>
      <div className="qd-choice__options has-cards">{equipChoices.map((action, index) => { const replaced = (action.replaceCardIds ?? []).map((id) => findInstance(game, id)).filter(Boolean) as MatCard[]; return <button type="button" className="is-card" autoFocus={index === 0} key={(action.replaceCardIds ?? []).join("+") || index} onClick={() => { setEquipChoices(null); act(action); }}>
        {replaced[0] && <span className="qd-choice__art"><img src={artistUrl(replaced[0]) ?? cardPlaceholderUrl} alt="" /></span>}
        <span className="qd-choice__text"><span className="qd-choice__kind">Discard and equip</span><b>{replaced.map((card) => card.name).join(" + ") || "Weapon"}</b><small>Discarded to free its Hands</small></span>
      </button>; })}</div>
      <footer className="qd-choice__secondary"><button type="button" onClick={() => setEquipChoices(null)}>Keep my Weapons</button></footer>
    </section></div>}
    {lesson && !modalOpen && <OrientationCoach key={lesson.id} lesson={lesson} progress={orientation.progress} onDismiss={() => orientation.dismiss(lesson.id)} onSkip={orientation.skip} />}
    {dialogChoice && <ChoiceDialog game={game} pending={dialogChoice} zones={zonePreview.current} onChoose={choose} />}
    {logOpen && <div className="playtest-inspector-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setLogOpen(false)}><section className="fight-log-dialog paper-stack" role="dialog" aria-modal="true" aria-labelledby="fight-log-title"><button className="modal-close" onClick={() => setLogOpen(false)} aria-label="Close fight log">×</button><span className="eyebrow">Department receipt</span><h2 id="fight-log-title">Fight log</h2><ol>{log.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ol><CommentaryTranscript lines={commentary} /></section></div>}
    {inspected && <Suspense fallback={null}><CardInspector card={inspected as never} imageUrl={artistUrl(inspected) ?? cardPlaceholderUrl} saved={false} positionLabel="Quick Duel card" onToggleSaved={() => undefined} onClose={() => setInspected(null)} /></Suspense>}
  </main></SeatContext.Provider>;
}

const HP_BANDS = [80, 60, 40, 20]; // above 80% band 5 … below 20% band 1
const hpBand = (percent: number) => 5 - HP_BANDS.filter((edge) => percent <= edge).length;
/** Which status look the life bar takes (strongest first): an arena draft effect, or a real damage-prevention status. */
function hpMood(seat: EngineSeat) {
  const arena = (seat as EngineSeat & { arena?: { effects: { id: string; stacks: number }[] } }).arena?.effects ?? [];
  const has = (id: string) => arena.some((entry) => entry.id === id);
  const guarded = has("barrier") || seat.statuses.some((status) => status.action === "preventDamage" && Number(status.amount) > 0);
  return [has("freeze") && "frozen", has("shock") && "shocked", has("poison") && "poisoned", has("burn") && "burning", guarded && "guarded", has("papercut") && "bleeding", has("wetfloor") && "soaked", has("brittle") && "creased", has("haste") && "rushed"].filter(Boolean) as string[];
}

function HudFighter({ seat, side, title, kicker }: { seat: EngineSeat; side: "player" | "ai"; title: string; kicker?: string }) {
  const percent = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  // The chip trail: after a Hit the lost chunk shows in cream, then drains away; a heal flashes the bar.
  const [trail, setTrail] = useState(percent);
  const [healed, setHealed] = useState(0);
  const [hurt, setHurt] = useState(0);
  const previous = useRef(percent);
  useEffect(() => {
    const before = previous.current; previous.current = percent;
    if (percent > before) { setTrail(percent); setHealed((value) => value + 1); return; }
    if (percent < before) { setHurt((value) => value + 1); const timer = window.setTimeout(() => setTrail(percent), 520); return () => window.clearTimeout(timer); }
  }, [percent]);
  const portrait = fighterIllustrationUrl(seat.character as MatCard) ?? artistUrl(seat.character as MatCard);
  const moods = hpMood(seat);
  const notches = Math.max(1, Math.floor(seat.maxHp / 5));
  return <div className={`battle-hud-fighter battle-hud-fighter--${side} hp-tier-${healthTier(seat.hp, seat.maxHp)} hp-band-${hpBand(percent)}${moods.map((mood) => ` hp-${mood}`).join("")}`} style={{ "--hp-progress": `${percent}%` } as CSSProperties}>
    {/* Phones: the fighter columns scroll away during an exchange, so the HUD carries a small portrait token. */}
    {portrait && <picture key={hurt} className={`hud-portrait${hurt ? " is-hurt" : ""}`} aria-hidden="true"><img src={portrait} alt="" decoding="async" /></picture>}
    <span><small>{side === "player" ? (kicker && kicker !== "Field Agent" ? `YOU · ${kicker}` : "YOU") : seat.isBoss ? "BOSS" : kicker ?? "COMPUTER"} · {seat.character.name}</small></span><b>{title}</b>
    <div className="hp-row"><strong>{seat.hp}<small> HP</small></strong><i role="progressbar" aria-label={`${seat.character.name} health${moods.length ? `, ${moods.join(", ")}` : ""}`} aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp}>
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
  </div>;
}

function bossTitle(game: EngineGame) {
  const boss = game as unknown as { stageIndex?: number; stage?: () => { title: string } | undefined };
  const stage = typeof boss.stage === "function" ? boss.stage() : undefined;
  return stage ? `${stage.title} · stage ${(boss.stageIndex ?? 0) + 1} of 3` : "Boss";
}

/** Tag Team / Boss Blitz roster: who is active, who is benched, who is down, and the tag buttons. */
function EngineRosterRail({ seat, tags, onTag }: { seat: EngineSeat; tags: EngineAction[]; onTag?: (action: EngineAction) => void }) {
  const { me: HUMAN, them: COMPUTER } = useSeats();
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

/** A card's printed name from anywhere in the catalog (commentary names cards that have left the table). */
function findCardName(game: EngineGame, catalogId: string) {
  return clashCardByCatalogId(catalogId)?.name ?? findName(game, catalogId) ?? "a card";
}

function findName(game: EngineGame, catalogId: string) {
  return [game.currentLocation, ...game.market].find((card) => card?.catalogId === catalogId)?.name ?? null;
}

function primaryAction(legal: EngineAction[], card: EngineCard) {
  const actions = legal.filter((action) => action.cardId === card.instanceId);
  return HAND_PRIORITY.map((type) => actions.find((action) => action.type === type)).find(Boolean) ?? actions[0] ?? null;
}

function actionHint(action: EngineAction | null) {
  if (!action) return undefined;
  if (action.replaceCardIds?.length) return "Swap Weapon";
  return ({ "play-attack": "Attack", "play-card": "Play", practice: "Practice", "bad-habit-focus": "+1 Focus" } as Record<string, string>)[action.type];
}

function answerHint(choice: EnginePending) {
  return choice.kind === "defense" ? "Block" : choice.kind === "reversal" ? "Counter" : "React";
}

/** The action pill's label for using the selected card. */
function useLabel(card: EngineCard, handChoice: EnginePending | null, action: EngineAction | null) {
  if (handChoice) return `${answerHint(handChoice)} · ${card.name}`;
  if (action?.type === "play-attack") return "Declare Attack →";
  return `${actionHint(action) ?? "Play"} · ${card.name}`;
}

function healthTier(hp: number, maxHp: number) {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  return ratio <= .34 ? "critical" : ratio <= .66 ? "warning" : "healthy";
}

function dockLabel(game: EngineGame, phase: MatPhase, selected: EngineCard | null, handChoice: EnginePending | null, HUMAN: number) {
  if (handChoice) return handChoice.kind === "defense" ? `Defend ${handChoice.zone ?? ""} or take it` : handChoice.kind === "reversal" ? "Counter or decline" : "React or pass";
  if (game.pendingChoice?.playerId === HUMAN) return "Make your decision";
  if (phase === "player-initiate") return "Equipment first";
  if (phase === "player-yell") return selected ? `${selected.name} selected` : `${game.players[HUMAN].attackCount ?? 0} attack${game.players[HUMAN].attackCount === 1 ? "" : "s"} played`;
  if (phase === "player-ascend") return `${game.players[HUMAN].focus} Focus to spend`;
  return "Opponent's turn";
}

function handHeading(game: EngineGame, phase: MatPhase, handChoice: EnginePending | null, human: EngineSeat) {
  if (handChoice?.kind === "defense") return `Defend ${handChoice.zone ?? "the strike"} or let it land`;
  if (handChoice?.kind === "reaction") return handChoice.window === "after-block" ? "Blocked! Play an after-Block Reaction or pass" : "Play a Reaction or pass";
  if (handChoice?.kind === "reversal") return "Return the favor immediately";
  if (game.pendingChoice) return "Waiting on a decision";
  if (phase === "player-initiate") return human.hand.some((card) => ["Weapon", "Gear", "Defense Equipment"].includes(card.subtype ?? "")) ? "Equip before the yelling starts" : "No Equipment in hand. Proceed to Yell.";
  if (phase === "player-yell") return "Choose your next card";
  if (phase === "player-ascend") return "Spend Focus at the Ascend desk";
  return "The opponent has initiative";
}

function coachLine(game: EngineGame, phase: MatPhase, legal: EngineAction[], selected: EngineCard | null, handChoice: EnginePending | null) {
  if (game.winner !== null) return "The field test is over. A rematch is one click away.";
  if (handChoice?.kind === "defense") return handChoice.options.length > 1 ? `A ${handChoice.zone} Attack is incoming. Glowing cards cover that zone; play one or take the hit.` : "No Defense in hand covers that zone. Base DEF still applies.";
  if (handChoice?.kind === "reversal") return "You blocked with a Defense. Choose an Attack for a counter, or decline.";
  if (phase === "player-initiate") return legal.some((action) => action.type === "play-card") ? "Equip any Equipment you want before Yell. Each Equip generates its printed Focus." : "Nothing to equip. Proceed to Yell.";
  if (phase === "player-yell") return selected ? `Declare ${selected.name}, or pick another card.` : legal.some((action) => action.type === "play-attack") ? "Pick an Attack, practice a Defense for Focus, or play a Kata or Consumable." : "No legal Attacks. Play support cards or proceed to Ascend.";
  if (phase === "player-ascend") return "Buy from the Market, decide the Combo offer, and promote if your Belt is ready. Then finish the turn.";
  return "The computer is taking its turn.";
}

/** Experimental status effects (engine/arena-rules.mjs `arena-effect` events) as mat cues: each effect has its own word and
 *  colour, and only heavy, physical moments shake the screen (docs/status-effects-display.md). The prop itself plays
 *  on the fighter's card (app/arena-card-fx.tsx). */
const LAND_WORD: Record<string, string> = { burn: "FWOOSH!", poison: "SPLORT!", freeze: "SEALED!", stapled: "KA-CHUNK!", redtape: "ZZZIP!", denied: "DENIED!", papercut: "SHHK!", wetfloor: "SPLOOSH!", barrier: "SNAP!", shock: "ZZZT!", haste: "RUSH!", brittle: "CRUMPLE!" };
const HEAVY = new Set(["stapled", "denied", "shock", "brittle"]);
type ArenaCue = { cue: string; accent: string; shake: boolean; rank: number };
function arenaCueFor(event: { [key: string]: unknown }): ArenaCue | null {
  const effect = String(event.effect ?? ""); const amount = Number(event.amount ?? 0);
  switch (event.kind) {
    case "applied": case "stacked": return { cue: LAND_WORD[effect] ?? `${String(event.effectName ?? effect).toUpperCase()}!`, accent: effect, shake: HEAVY.has(effect), rank: 8 };
    case "tear": return { cue: "RIIIP!", accent: "freeze", shake: true, rank: 9 };
    case "tick": return { cue: effect === "burn" ? `SIZZLE −${amount}` : `DRIP −${amount}`, accent: effect, shake: false, rank: 7 };
    case "jolt": return { cue: `ZZZT! −${amount}`, accent: "shock", shake: true, rank: 8 };
    case "denied": return { cue: "VOID!", accent: "denied", shake: true, rank: 8 };
    case "cut": return { cue: `SHHK! −${amount}`, accent: "papercut", shake: false, rank: 6 };
    case "crease": return { cue: `CRINKLE +${amount}`, accent: "brittle", shake: false, rank: 5 };
    case "absorbed": return { cue: `FILED! −${amount}`, accent: "barrier", shake: false, rank: 6 };
    case "reimburse": return { cue: `KA-CHING! +${amount}`, accent: "reimburse", shake: false, rank: 6 };
    case "zone-locked": return { cue: "PINNED!", accent: "stapled", shake: false, rank: 4 };
    case "rush-draw": return { cue: "+1 CARD", accent: "haste", shake: false, rank: 3 };
    case "resisted": return { cue: "RESISTED", accent: "stapled", shake: false, rank: 3 };
    default: return null;
  }
}
function arenaVfx(events: { type: string; [key: string]: unknown }[], side: (id: unknown) => "human" | "computer") {
  const cues = events.filter((event) => event.type === "arena-effect").map((event) => ({ event, cue: arenaCueFor(event) })).filter((entry): entry is { event: typeof entry.event; cue: ArenaCue } => Boolean(entry.cue));
  if (!cues.length) return null;
  const top = cues.reduce((best, entry) => (entry.cue.rank > best.cue.rank ? entry : best), cues[0]);
  const who = side(top.event.player);
  const announcement = `${who === "human" ? "You" : "The opponent"}: ${top.cue.cue.toLowerCase()}`;
  return {
    cue: top.cue.cue, cueScale: top.cue.rank >= 8 ? 1.35 : 1.1, announcement, overrideAttack: top.event.kind === "tear" || top.event.kind === "applied" || top.event.kind === "stacked", accent: top.cue.accent, shake: top.cue.shake,
    vfx: { screen: top.cue.shake ? "impact" as const : undefined, cue: top.cue.cue, cueScale: top.cue.rank >= 8 ? 1.35 : 1.1, tone: "summary" as const, announcement, accent: top.cue.accent } as Omit<Vfx, "id">,
  };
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
  const arena = arenaVfx(events, side);
  if (attack && arena?.overrideAttack) {
    const attacker = side(attack.attacker); const defender = side(attack.defender);
    return { impact: impactOf(attack, defender, Boolean(knockout)), [attacker]: "attack" as VfxKind, [defender]: knockout ? "ko" as VfxKind : "hit" as VfxKind, screen: "impact", cue: knockout ? "K.O.!" : arena.cue, cueScale: knockout ? 1.7 : arena.cueScale ?? 1.4, tone: "damage", announcement: arena.announcement, accent: knockout ? undefined : arena.accent };
  }
  if (!attack && arena) return arena.vfx;
  if (attack) {
    const damage = Number(attack.damage);
    const blocked = damage <= 0;
    const tier = IMPACT_WORDS.find((entry) => damage >= entry.min) ?? IMPACT_WORDS[IMPACT_WORDS.length - 1];
    const word = tier.words[game.events.length % tier.words.length];
    const attacker = side(attack.attacker); const defender = side(attack.defender);
    const kinds: Partial<Record<"human" | "computer", VfxKind>> = { [attacker]: "attack", [defender]: knockout ? "ko" : blocked ? "block" : "hit" };
    return {
      ...kinds, impact: impactOf(attack, defender, Boolean(knockout)), screen: blocked ? undefined : "impact", cue: knockout ? "K.O.!" : blocked ? "BLOCK!" : word, cueScale: knockout ? 1.7 : blocked ? 1.1 : tier.scale,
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

function NativeCardArt({ card }: { card: MatCard }) {
  const glyph = isAttackCard(card) ? "✦" : isDefenseCard(card) ? "◆" : card.subtype === "Kata" ? "◎" : card.cardType === "Combo" ? "∞" : "✺";
  return <span className="native-card-art" aria-hidden="true"><span className="native-card-ribbon">{card.subtype || card.cardType}</span><b>{glyph}</b><strong>{card.name}</strong><small>{(card.rulesText ?? "No additional effect.").slice(0, 112)}</small><em>DDB · CERTIFIED COPY</em></span>;
}

const cardKind = (card: EngineCard) => isAttackCard(card) ? "attack" : isDefenseCard(card) ? "defense" : card.subtype === "Kata" ? "kata" : card.cardType.toLocaleLowerCase();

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
  pill: ReactNode;
};

/**
 * The hand as a free-floating fan along the bottom edge: no panel, cards tucked low until hover,
 * keyboard focus, a tap, a selection or an answer window raises them. The ledger (counters) and
 * the action pill sit in their own columns, so the fan can never cover them.
 */
function HandFan({ cards, raised, idle, answering, heading, selectedId, enabled, hintFor, previewFor, onPress, onHover, onInspect, onToggle, pill }: HandFanProps) {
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
  return <section className={`qd-hand${raised ? " is-raised" : ""}${idle ? " is-idle" : ""}${answering ? ` is-answering is-answering--${answering}` : ""}${selectedId ? " has-selection" : ""}`} aria-label="Your hand">
    <div className="qd-hand-fan-zone" onPointerEnter={(event) => event.pointerType === "mouse" && onHover(true)} onPointerLeave={(event) => event.pointerType === "mouse" && onHover(false)}>
      <ol className="qd-hand-fan" id="qd-hand-fan" aria-label={`Your hand, ${cards.length} card${cards.length === 1 ? "" : "s"}. ${heading}`} onKeyDown={moveFocus}>
        {cards.map((card, index) => <HandCard key={card.instanceId} card={card} offset={index - middle} total={cards.length} selected={selectedId === card.instanceId} playable={enabled(card)} answer={Boolean(answering) && enabled(card)} hint={hintFor(card)} preview={previewFor(card)}
          onPress={() => onPress(card)} onInspect={() => onInspect(card)} />)}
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

/** Tone shapes, so a preview never relies on colour alone. */
const PREVIEW_ICON: Record<PreviewTone, string> = { hit: "▲", lethal: "✖", stopped: "■", avoided: "↷" };
const previewClass = (line: PreviewLine) => `qd-preview qd-preview--${line.whose} qd-preview--${line.tone}`;
const zoneText = (line: PreviewLine) => `Best ${line.zones![0].zone} · ${line.zones!.map((entry) => `${entry.zone} ${entry.amount}`).join(" · ")}`;
const hpText = (line: PreviewLine) => line.hpBefore !== null && line.hpAfter !== null ? `${line.whose === "opponent" ? "Opponent" : "You"} ${line.hpBefore} → ${line.hpAfter} HP` : null;
/** The preview as one sentence for accessible names and the stage readout. */
function previewSentence(line: PreviewLine) {
  const zones = line.zones && line.zones.length > 1 ? ` ${zoneText(line)}.` : "";
  const hp = hpText(line);
  return `Preview for ${line.whose === "opponent" ? "the opponent" : "you"}: ${line.headline}. ${line.detail}.${hp ? ` ${hp}.` : ""}${zones}`;
}

function HandCard({ card, offset, total, selected, playable, answer, hint, preview, onPress, onInspect }: { card: MatCard; offset: number; total: number; selected: boolean; playable: boolean; answer: boolean; hint?: string; preview: PreviewLine | null; onPress: () => void; onInspect: () => void }) {
  const art = artistUrl(card);
  const kindLabel = String(card.details?.Type ?? card.subtype ?? card.cardType);
  const zone = card.zone && card.zone !== "—" ? card.zone : null;
  const focus = card.focusValue ?? card.details?.["Focus Value"];
  const action = playable && hint ? hint : null;
  const label = `${card.name}, ${kindLabel}${zone ? `, ${zone}` : ""}. ${selected ? (action ? `Selected. Press again to ${action}.` : "Selected. Not playable right now.") : action ? `Press to look closer, then again to ${action}.` : "Not playable right now. Press to look closer."}${preview ? ` ${previewSentence(preview)}` : ""}`;
  // The fan pose lives on the slot, so the card inside stays free for useCardMotion's draw animation.
  return <li className={`qd-hand-slot${playable ? " is-playable" : " is-unplayable"}${answer ? " is-answer" : ""}${selected ? " is-selected" : ""}`} style={{ "--fan-offset": offset, "--fan-total": total } as CSSProperties}>
    <article className={`qd-hand-card qd-hand-card--${cardKind(card)}`} draggable={playable} onDragStart={(event) => beginCardDrag(event, card, playable)} data-card-id={card.id}>
      <button type="button" className="qd-hand-card-face" aria-disabled={!playable || undefined} aria-label={label} onClick={onPress}>
        <span className="qd-hand-card-tab" aria-hidden="true"><b>{action ?? kindLabel}</b>{zone && <i>{zone}</i>}{focus !== undefined && focus !== null && focus !== "—" && <em title="Focus value">{focus}</em>}</span>
        <span className="qd-hand-card-art">{art ? <img src={art} alt="" loading="lazy" decoding="async" draggable={false} /> : <NativeCardArt card={card} />}</span>
        {preview && <span className={`qd-hand-card-preview ${previewClass(preview)}`} aria-hidden="true">
          <b><i>{PREVIEW_ICON[preview.tone]}</i>{preview.whose === "opponent" ? "→ " : ""}{preview.headline}</b>
          {/* The numbers behind it read once the card stands up and zooms. */}
          <span className="qd-hand-card-preview-more"><small>{preview.detail}</small>{preview.zones && preview.zones.length > 1 && <small>{zoneText(preview)}</small>}{preview.breakdown && <small>{preview.breakdown}</small>}</span>
        </span>}
      </button>
      <button type="button" className="qd-hand-card-inspect" onClick={onInspect} aria-label={`Inspect ${card.name}`}>Inspect</button>
    </article>
  </li>;
}

function PlayCard({ card, selected, disabled, hint, onClick, onInspect, price }: { card: MatCard; selected?: boolean; disabled?: boolean; hint?: string; onClick?: () => void; onInspect: () => void; price?: string }) {
  const art = artistUrl(card);
  const kind = cardKind(card);
  const canDrag = !disabled && Boolean(onClick);
  return <article className={`play-card play-card--${kind} ${selected ? "is-selected" : ""} ${disabled ? "is-disabled" : ""}`} draggable={canDrag} onDragStart={(event) => beginCardDrag(event, card, canDrag)} data-card-id={card.id}>
    <button className="play-card-main" disabled={disabled || !onClick} onClick={onClick} aria-label={`${hint ?? "Use"} ${card.name}`}>
      <span className="play-card-art-window">{art ? <img src={art} alt="" loading="lazy" decoding="async" /> : <NativeCardArt card={card} />}</span>
      <span className="play-card-kind">{hint && !disabled ? hint : card.subtype || card.cardType}</span>
      <span className="play-card-fallback"><b>{card.name}</b><small>{(card.rulesText ?? "No additional effect.").slice(0, 88)}</small><em>{card.catalogId}</em></span>
      <span className="play-card-meta"><b>{price ?? card.fpCost ?? "—"}<small> COST</small></b><strong>{card.focusValue ?? "—"}<small> FOCUS</small></strong><em>{card.zone ?? "—"} · {card.timing ?? "—"}</em></span>
    </button>
    <button className="play-card-inspect" onClick={onInspect} aria-label={`Inspect ${card.name}`}>Inspect</button>
  </article>;
}

function StatGlyph({ stat }: { stat: "HP" | "FP" | "ATK" | "DEF" | "SPD" }) {
  const paths = {
    HP: <path d="M12 20s-7-4.4-9.2-8.3C.8 8.2 2.6 4.5 6.4 4.5c2.1 0 3.4 1.2 4.1 2.4.7-1.2 2-2.4 4.1-2.4 3.8 0 5.6 3.7 3.6 7.2C16 15.6 12 20 12 20Z" />,
    FP: <path d="M18.5 12a6.5 6.5 0 1 1-6.5-6.5c3 0 5 1.8 5 4.1 0 2-1.7 3.5-3.8 3.5-1.7 0-2.9-1-2.9-2.3 0-1.1.9-1.9 2.1-1.9" />,
    ATK: <path d="M6.3 11.2V7.1c0-1.6 2.2-1.7 2.2-.1V5.8c0-1.6 2.2-1.7 2.2-.1V5c0-1.6 2.2-1.6 2.2 0v.8c0-1.5 2.2-1.5 2.2.1v5l1-1.1c1.1-1.2 3 .2 2 1.6l-3.7 5.2V20H8.2v-3.2l-3-3.7c-1-1.3.2-3 1.1-1.9Z" />,
    DEF: <path d="M12 2.7 19 5v5.5c0 4.4-2.7 7.7-7 10.8-4.3-3.1-7-6.4-7-10.8V5l7-2.3Z" />,
    SPD: <path d="M13.5 2.5 5.8 13h5l-1 8.5L18.2 10h-5.1l.4-7.5Z" />,
  };
  return <svg className={`fighter-stat-glyph stat-${stat.toLocaleLowerCase()}`} viewBox="0 0 24 24" aria-hidden="true">{paths[stat]}</svg>;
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
  const statuses = statusLabels(seat);
  const pose = useFighterPose({ game, seat, vfx: vfx === "attack" || vfx === "hit" || vfx === "block" || vfx === "ko" || vfx === "promotion" ? vfx : undefined, vfxId: moment?.id, zone: moment?.zone, damage: moment?.damage, reversal: moment?.reversal, pinned: sprites?.pinned?.[seat.id] ?? null });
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
    <div className="fighter-status-tray" aria-label={`${fighter.name} current statuses`}>{statuses.length ? statuses.map((status) => <span key={status}>{status}</span>) : <span>Standing ready</span>}</div>
    <p className="fighter-ability"><b>Registered ability</b><span>{fighter.rulesText ?? "No additional ability."}</span></p>
    <button type="button" className="fighter-loadout" onClick={onLoadout} aria-haspopup="dialog" aria-label={`${fighter.name} loadout: ${seat.equipment.length} Equipment, see every stat source`}>
      <span className="fighter-loadout__label">Loadout</span>
      <span className="fighter-loadout__gear" aria-hidden="true">{seat.equipment.slice(0, 4).map((item) => <i key={item.instanceId} className={seat.exhaustedEquipment.includes(item.instanceId ?? "") ? "is-exhausted" : ""}>{(item.subtype ?? "E").slice(0, 1)}</i>)}{seat.equipment.length > 4 && <i>+{seat.equipment.length - 4}</i>}</span>
      <small>{seat.equipment.length ? `${seat.equipment.length} equipped` : "Stats"}</small>
    </button>
    {onOpenCombo && <button type="button" className="fighter-combo-launch" onClick={onOpenCombo} aria-label={`Open Combo docket, ${seat.learnedCombos.length} of 2 learned`}><span>∞ COMBOS</span><b>{seat.learnedCombos.length}/2</b><small>Open docket</small></button>}
    {decor?.panel}
  </section>;
}

function StageSlot({ card, side, label, onInspect }: { card: MatCard | null; side: "player" | "ai"; label: string; onInspect: (card: MatCard) => void }) {
  return <div className={`clash-card-slot clash-card-slot--${side} ${card ? "is-occupied" : ""}`}>
    <span>{label}</span>
    {card ? <button type="button" onClick={() => onInspect(card)} aria-label={`Inspect ${card.name}`} key={card.instanceId ?? card.id}>
      <span className="clash-card-art">{artistUrl(card) ? <img src={artistUrl(card)} alt="" /> : <NativeCardArt card={card} />}</span>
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
    <header className="combat-stage-heading"><button type="button" onClick={() => location && onInspect(location)}><span>Current Scene</span><b>{location?.name ?? "No Location"}</b><small><i>SCENE RULE</i>{location?.rulesText ?? "Locations are switched off for this table. No scene rules apply."}</small></button><div><span>ROUND</span><b>{game.round}</b><small>{PHASE_WORD[phase]}</small></div></header>
    <div className="clash-field" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} aria-label="Combat stage. Drag a playable card here or use its button.">
      <StageSlot card={humanCard as MatCard | null} side="player" label={incoming ? "Your response" : "Your declaration"} onInspect={onInspect} />
      <div className="clash-seal" aria-label={`${hotZone ?? "No"} combat zone`}><span>{settled ? (exchange.damage > 0 ? "HIT" : "BLOCK") : PHASE_WORD[phase]}</span><b>{(hotZone ?? "—").slice(0, 1)}</b><small>{hotZone ?? "Choose a card"}</small></div>
      <StageSlot card={computerCard as MatCard | null} side="ai" label={incoming ? "Incoming strike" : "Opponent filing"} onInspect={onInspect} />
      {stageLine && <div className={`clash-preview ${previewClass(stageLine)}`} aria-hidden="true">
        <span>{selected && preview ? `Preview · ${selected.name}` : "If you take the hit"}</span>
        <b><i>{PREVIEW_ICON[stageLine.tone]}</i>{hpText(stageLine) ?? stageLine.headline}</b>
        <small>{stageLine.headline} · {stageLine.detail}</small>
        {stageLine.zones && stageLine.zones.length > 1 && <small>{zoneText(stageLine)}</small>}
      </div>}
    </div>
    {/* Always mounted, so screen readers hear each new preview. */}
    <p className="sr-only" role="status" aria-live="polite">{stageLine ? `${selected && preview ? selected.name : "Taking the hit"}. ${previewSentence(stageLine)}` : ""}</p>
    <div className="combat-zone-board" aria-label="Combat zones">{["High", "Mid", "Low"].map((zone) => <span className={hotZone?.includes(zone) ? "is-hot" : ""} key={zone}><b>{zone.slice(0, 1)}</b>{zone}</span>)}</div>
    <div className="live-mat-play live-mat-play--stage">
      <Lane label="Your filed cards" cards={human.played.filter((card) => !human.equipment.includes(card))} onInspect={onInspect} />
      <Lane label="Opponent filings" cards={computer.played.filter((card) => !computer.equipment.includes(card))} onInspect={onInspect} />
    </div>
    {exchange ? <blockquote className={`impact-readout exchange-receipt is-${exchange.damage > 0 ? "hit" : "block"}`} key={exchange.key}>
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
      <span className="mat-card-visual">{artistUrl(card) ? <img src={artistUrl(card)} alt="" /> : <NativeCardArt card={card} />}</span>
      <span className="mat-card-copy"><b>{card.name}</b><small>{card.subtype || card.cardType}{card.zone ? ` · ${card.zone}` : ""}</small></span>
    </button>) : <p>No cards committed this turn.</p>}</div>
  </section>;
}

const STATION_ORDER = ["market", "combo", "belt"] as const;
const STATION_NAME: Record<DeskView, string> = { market: "Buy", combo: "Combo", belt: "Belt" };
const STATION_TITLE: Record<DeskView, string> = { market: "Acquisition Desk", combo: "Combo Docket", belt: "Belt Check" };

/** What the player should do at this station, in one sentence (live Ascend only). */
function stationCoach(view: DeskView, req: BeltRequirements, offerName: string | null, canLearn: boolean, affordable: number, healHp: number | null): string {
  if (req.ready && view !== "belt") return `You qualify for ${req.next?.name} Belt. Open the Belt step to promote.`;
  if (healHp !== null && view !== "belt") return `You hold a Training Stripe: spend it in the Belt step to recover ${healHp} HP.`;
  if (view === "market") return affordable ? `Optional: buy up to what your Focus allows (${affordable} card${affordable === 1 ? "" : "s"} in reach). Then go on to the Combo step.` : "Nothing in the Market is in reach with your Focus. Go on to the Combo step.";
  if (view === "combo") return offerName ? (canLearn ? `Optional: learn ${offerName} now, or pass on it. Then go on to the Belt step.` : `${offerName} is on offer but you cannot learn it right now. Go on to the Belt step.`) : "No Combo is on offer. Go on to the Belt step.";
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
  return <section className="ascend-belt belt-panel">
    <span className="eyebrow">Certification ledger</span><h3>{belts[seat.beltIndex].name} Belt · {seat.xp} XP</h3>
    <div className="belt-track">{belts.map((belt, index) => <span className={index <= seat.beltIndex ? "earned" : ""} key={belt.name} style={{ "--belt-rank": belt.color } as CSSProperties} title={`${belt.name} Belt · ${belt.xp} XP · ${belt.exam.title}`}>{belt.name.slice(0, 1)}</span>)}</div>
    {req.next ? <div className={`belt-checklist${req.ready ? " is-ready" : ""}`} role="group" aria-label={`Requirements for ${req.next.name} Belt`}>
      <header><span>Next: {req.next.name} Belt</span><em>{req.next.rewardSummary}</em></header>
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
  </section>;
}

/** The Combo step: the offered Combo as its printed card, what it needs and what it pays, why you cannot learn it, and the Combos you know. */
function ComboStation({ game, offer, learn, decline, onAct, onInspect }: { game: EngineGame; offer: MatCard | null; learn?: EngineAction; decline?: EngineAction; onAct: (action: EngineAction) => void; onInspect: (card: MatCard) => void }) {
  const { me: HUMAN, them: COMPUTER } = useSeats();
  const human = game.players[HUMAN];
  const price = offer ? Number(offer.fpCost ?? 0) : 0;
  const blocker = !offer || learn ? null
    : human.comboAttemptedThisTurn ? "You already took your Combo attempt this turn."
    : human.learnedCombos.length >= 2 ? "You already know two Combos. That is the limit."
    : price > human.focus ? `It costs ${price} Focus and you have ${human.focus}. Earn Focus in a Yell or from the Market and try again next turn.`
    : "You cannot learn it right now.";
  const art = (card: MatCard) => artistUrl(card) ?? cardPlaceholderUrl;
  return <section className="ascend-combo combo-station" aria-label="Combo offer">
    <header><div><span className="eyebrow">One face-up offer · one attempt per turn</span><h3>{human.learnedCombos.length} of 2 Combos learned</h3></div><span className="combo-limit">{human.comboAttemptedThisTurn ? "Attempt filed" : "Ready"}</span></header>
    {offer ? <div className="combo-station-offer">
      <button type="button" className="combo-station-card" onClick={() => onInspect(offer)} aria-label={`Inspect ${offer.name}`}><img src={art(offer)} alt={`${offer.name}, printed Combo card`} decoding="async" /><span>Inspect</span></button>
      <div className="combo-station-info">
        <span className="eyebrow">{offer.catalogId} · Combo</span>
        <h3>{offer.name}</h3>
        <dl>
          <div><dt>You need</dt><dd>{comboRequirementText(offer)}</dd></div>
          <div><dt>You get</dt><dd>{offer.rulesText || "No additional effect."}</dd></div>
          <div><dt>Cost</dt><dd><b>{price} Focus</b> · you have {human.focus}</dd></div>
        </dl>
        {blocker && <p className="combo-station-blocker" role="status">{blocker}</p>}
        <div className="combo-station-actions">
          {learn && <button type="button" className="button primary" onClick={() => onAct(learn)}>Learn {offer.name} · {price} Focus</button>}
          {decline && <button type="button" className="button ghost" onClick={() => onAct(decline)}>{learn ? "Pass on it" : "Pass Combo"}</button>}
        </div>
      </div>
    </div> : <p className="combo-station-empty">No Combo is on offer right now. A new one is turned face up at each Ascend.</p>}
    {human.learnedCombos.length > 0 && <div className="combo-station-known"><h4>Combos you know</h4><ul>{human.learnedCombos.map((combo) => <li key={combo.instanceId}><button type="button" onClick={() => onInspect(combo as MatCard)}><img src={art(combo as MatCard)} alt="" decoding="async" /><span><b>{combo.name}</b><small>{comboRequirementText(combo as MatCard)}</small></span></button></li>)}</ul></div>}
  </section>;
}

function AscendDesk({ game, view, legal, note, onView, onAct, onInspect, onClose, onFinish }: { game: EngineGame; view: DeskView; legal: EngineAction[]; note?: ReactNode; onView: (view: DeskView) => void; onAct: (action: EngineAction) => void; onInspect: (card: MatCard) => void; onClose: () => void; onFinish: (() => void) | null }) {
  const { me: HUMAN, them: COMPUTER } = useSeats();
  const human = game.players[HUMAN];
  const offer = human.comboOffered as MatCard | null;
  const learn = legal.find((action) => action.type === "learn-combo");
  const decline = legal.find((action) => action.type === "decline-combo");
  const promote = legal.find((action) => action.type === "promote");
  const recover = legal.find((action) => action.type === "recover-training-stripe");
  const live = game.activePlayer === HUMAN && game.phase === "Ascend";
  const req = beltRequirements(game, human);
  const stripes = stripeStatus(game, human, Boolean(recover));
  const affordable = legal.filter((action) => action.type === "purchase").length;
  const [confirmFinish, setConfirmFinish] = useState(false);
  const stationIndex = STATION_ORDER.indexOf(view);
  const following = STATION_ORDER[stationIndex + 1] as DeskView | undefined;
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!promote) setConfirmFinish(false); }, [promote]);
  const stationNote = (station: DeskView) => station === "market" ? (affordable ? `${affordable} in reach` : "none in reach") : station === "combo" ? (offer ? "offer waiting" : "no offer") : req.ready ? "Promote now!" : recover ? "heal ready" : req.checkUsed ? "check used" : req.xp.met && req.exam?.done ? "ready" : "requirements";
  const finish = () => { if (promote) setConfirmFinish(true); else onFinish?.(); };
  return <div className="ascend-desk-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section ref={dialogRef} tabIndex={-1} className={`ascend-desk paper-stack ${live ? "ascend-desk--functional" : ""}`} role="dialog" aria-modal="true" aria-labelledby="ascend-desk-title">
      <header className="ascend-desk-header">
        <div><span className="eyebrow">{live ? `Ascend review · step ${stationIndex + 1} of 3` : "Reference desk · inspection only"}</span><h2 id="ascend-desk-title">{STATION_TITLE[view]}</h2><p>{live ? stationCoach(view, req, offer?.name ?? null, Boolean(learn), affordable, recover ? stripes.healHp : null) : "Inspect this station without advancing the turn."}</p></div>
        <div className="ascend-desk-balance"><span>Available Focus</span><b>{human.focus}</b><small>{affordable} of {game.market.length} Market cards in reach</small></div>
        <button className="modal-close" onClick={onClose} aria-label="Close Ascend Desk">×</button>
      </header>
      <nav className="ascend-desk-stations" aria-label="Ascend steps">{STATION_ORDER.map((station, index) => <button type="button" key={station} className={`button ${view === station ? "primary" : "ghost"}${station === "belt" && req.ready ? " is-ready" : ""}`} aria-current={view === station ? "step" : undefined} onClick={() => onView(station)}><b aria-hidden="true">{index + 1}</b><span>{STATION_NAME[station]}</span><small>{stationNote(station)}</small></button>)}</nav>
      <div className="ascend-desk-body">
        {note}
        {live && !req.ready && recover && view !== "belt" && <div className="ascend-promo-banner" role="status"><span><b>Training Stripe ready.</b> Spend it to recover {stripes.healHp} HP ({human.hp}/{human.maxHp}).</span><button type="button" className="button primary" onClick={() => onView("belt")}>Open Belt Check →</button></div>}
        {live && req.ready && view !== "belt" && <div className="ascend-promo-banner" role="status"><span><b>Promotion ready.</b> You qualify for {req.next?.name} Belt.</span><button type="button" className="button primary" onClick={() => onView("belt")}>Open Belt Check →</button></div>}
        {view === "market" && <section className="ascend-market" aria-label="Shared Market">
          <header><div><span className="eyebrow">{game.market.length} live records · full cards</span><h3>Choose with the text visible</h3></div><p>Each purchase is replaced by the top Market card.</p></header>
          <div className="ascend-market-grid">{game.market.map((card) => { const buy = legal.find((action) => action.type === "purchase" && action.cardId === card.instanceId); return <PlayCard key={card.instanceId} card={card} price={String(game.purchaseCost(human, card))} hint={buy ? "Buy" : undefined} disabled={!buy} onClick={buy ? () => onAct(buy) : undefined} onInspect={() => onInspect(card)} />; })}</div>
        </section>}
        {view === "combo" && <ComboStation game={game} offer={offer} learn={learn} decline={decline} onAct={onAct} onInspect={onInspect} />}
        {view === "belt" && <BeltCheck game={game} seat={human} req={req} live={live} promote={promote} recover={recover} onAct={onAct} />}
      </div>
      {onFinish && <footer className="ascend-desk-footer">
        {confirmFinish ? <div className="ascend-finish-confirm" role="alertdialog" aria-label="Finish without promoting?"><p><b>You can still promote to {req.next?.name} Belt.</b> Finish your turn anyway?</p><div className="ascend-guide-actions"><button type="button" className="button primary" autoFocus onClick={() => { onView("belt"); setConfirmFinish(false); }}>Go to Belt Check</button><button type="button" className="button ghost" onClick={onFinish}>Finish without promoting</button></div></div>
          : <div className="ascend-guide-actions">
            {promote && view !== "belt" && <button type="button" className="button primary is-ready" onClick={() => onView("belt")}>Promote to {req.next?.name} →</button>}
            {following && <button type="button" className={promote ? "button ghost" : "button primary"} onClick={() => onView(following)}>Next: {STATION_NAME[following]} →</button>}
            <button type="button" className={following || promote ? "button ghost" : "button primary"} onClick={finish}>Finish turn → Hide</button>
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
  const tone = pending.kind === "denied-attack" ? "stamp" : pending.kind === "status-reward" || (pending as { characterAbility?: string }).characterAbility ? "brass" : zoneChoice ? "action" : "ink";
  useEffect(() => {
    const sheet = sheetRef.current;
    sheet?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < pending.options.length && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); onChoose([...primary, ...secondary][index].id); return; }
      if (event.key !== "Tab" || !sheet) return;
      const buttons = [...sheet.querySelectorAll<HTMLButtonElement>("button")];
      if (!buttons.length) return;
      const first = buttons[0]; const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (option: EnginePending["options"][number]) => [...primary, ...secondary].indexOf(option) + 1;
  return <div className="qd-choice" role="presentation">
    <section ref={sheetRef} className={`qd-choice__sheet tone-${tone}`} role="dialog" aria-modal="true" aria-labelledby="qd-choice-title" aria-describedby="qd-choice-prompt">
      <header className="qd-choice__head">
        {source && <span className="qd-choice__source"><img src={artistUrl(source as MatCard) ?? cardPlaceholderUrl} alt="" /></span>}
        <div><span className="qd-choice__eyebrow">Your decision{source ? ` · ${source.name}` : ""}</span><h2 id="qd-choice-title">{choiceTitle(pending)}</h2><p id="qd-choice-prompt">{choicePrompt(game, pending, HUMAN)}</p></div>
      </header>
      {zoneChoice ? <div className="qd-choice__zones">{primary.map((option) => { const damage = zones?.find((entry) => entry.zone.toLowerCase() === option.id.toLowerCase()); return <button type="button" key={option.id} className={option.id === best ? "is-best" : ""} onClick={() => onChoose(option.id)} aria-keyshortcuts={String(key(option))}>
        <b aria-hidden="true">{ZONE_LETTER[option.id] ?? option.label[0]}</b><span>{option.label}</span>{damage && <small>{damage.amount} damage if unblocked</small>}{option.id === best && <em>Best zone</em>}<kbd aria-hidden="true">{key(option)}</kbd>
      </button>; })}</div>
        : <div className={`qd-choice__options${primary.some((option) => cardFor(option)) ? " has-cards" : ""}`}>{primary.map((option) => { const card = cardFor(option); return <button type="button" key={option.id} className={card ? "is-card" : "is-text"} onClick={() => onChoose(option.id)} aria-keyshortcuts={String(key(option))}>
          {card && <span className="qd-choice__art"><img src={artistUrl(card as MatCard) ?? cardPlaceholderUrl} alt="" loading="lazy" /></span>}
          <span className="qd-choice__text">{card && <span className="qd-choice__kind">{card.subtype || card.cardType}</span>}<b>{option.label}</b>{card?.rulesText && <small>{card.rulesText}</small>}</span>
          <kbd aria-hidden="true">{key(option)}</kbd>
        </button>; })}</div>}
      {secondary.length > 0 && <footer className="qd-choice__secondary">{secondary.map((option) => <button type="button" key={option.id} onClick={() => onChoose(option.id)} aria-keyshortcuts={String(key(option))}>{option.label}<kbd aria-hidden="true">{key(option)}</kbd></button>)}</footer>}
    </section>
  </div>;
}

function ResultCertificate({ game, payroll, addendum, report, friendly, onRematch, onExit }: { game: EngineGame; payroll: React.ReactNode; addendum?: ReactNode; report?: ReactNode; friendly?: boolean; onRematch: () => void; onExit: () => void }) {
  const { me: HUMAN, them: COMPUTER } = useSeats();
  const won = game.winner === HUMAN;
  const winner = game.players[game.winner ?? 0].character as MatCard;
  const art = artistUrl(winner);
  const human = game.players[HUMAN];
  const loser = game.players.find((seat) => seat.id !== game.winner);
  const winnerLine = voiceLine(winner.catalogId ?? "", "win", game.round + game.seed);
  const loserLine = loser && !loser.isBoss ? voiceLine(loser.character.catalogId ?? "", "lose", game.seed) : null;
  return <section className={`match-result paper-stack ${won ? "is-victory" : "is-defeat"}`}>
    {won && <VictoryTape />}
    <div className="ko-slam" aria-hidden="true"><b>K.O.!</b><span>{won ? "Opponent filed under defeated" : "You have been filed under defeated"}</span></div>
    <div className="victory-certificate">
      <div className="victory-stamp">{won && <StampBurst />}<span>{won ? "VICTORY" : "CLOSED"}</span><b>{won ? "CERTIFIED" : "FIELD TEST"}</b></div>
      <div className="victory-fighter">
        <div className="victory-art-frame">{art ? <img src={art} alt={winner.name} /> : <NativeCardArt card={winner} />}<span>{won ? "OFFICIAL WINNER" : "OFFICIAL PROBLEM"}</span></div>
        <div className="victory-copy">{winnerLine && <blockquote className="victory-quote">“{winnerLine}” <cite>{winner.name}</cite></blockquote>}<span className="eyebrow">Department of Questionably Regulated Martial Arts · {reasonLabel(game.reason)}</span><h2>{friendly ? `${winner.name} wins the friendly.` : won ? `${winner.name} remains standing!` : `${winner.name} wins the field test.`}</h2>{loserLine && loser && <p className="victory-retort">{loser.character.name}: “{loserLine}”</p>}<p>{friendly ? "No payroll for friendlies. Bragging rights have been filed in triplicate." : won ? "Confetti has been authorized and the clipboard has been notified." : "The Department has approved an immediate rematch."}</p></div>
      </div>
      <dl className="match-report"><div><dt>{game.round}</dt><dd>Rounds</dd></div><div><dt>{human.xp}</dt><dd>XP filed</dd></div><div><dt>{human.purchases ?? 0}</dt><dd>Cards acquired</dd></div><div><dt>{human.learnedCombos.length}</dt><dd>Combos learned</dd></div></dl>
      {!friendly && payroll}
      {addendum}
      {report}
      <div className="victory-certificate-footer"><div className="victory-signature"><span>Certified by</span><b>Assistant Deputy Sensei, Filing Division</b><small>No one verified this signature.</small></div><div className="match-result-actions"><button className="button primary" onClick={onRematch}>Rematch</button><button className="button ghost" onClick={onExit}>Back to setup</button></div></div>
    </div>
  </section>;
}
