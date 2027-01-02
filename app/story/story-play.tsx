// One chapter, played on a phone (framework M1.5): the board screen, the dice, the travelling peg, the sheets, the scene
// player and the receipt, driven by the engine's chapter run. Each tap is one engine action (step); the log it returns
// is animated (the throw tumbles, the peg hops space by space, the space is revealed) in under 1.2 s, and at once under
// reduced motion. The host owns the save (onChange gets the action log; framework §8.3 saves seed + actions) and the
// bouts (onBout launches the engine's boutSetup as the protagonist and files the result back).
import { Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createChapterRun, describe, replay, step } from "../../engine/story/chapter-run.mjs";
import { aheadOf } from "../../engine/story/board.mjs";
import { SagaBoard, type BoardLight } from "./story-board";
import { SagaDice } from "./story-dice";
import { Autopilot, autopilotMode, autopilotPrefs } from "./story-autopilot";
import { StopAutopilot, StopSlot } from "./story-stopbar";
import { useBoardFocusGuard } from "./board-focus";
import { BoutSheet, BranchSheet, ChoiceSheet, LevelUpSheet, MenuSheet, SpaceSheet } from "./story-sheet";
import { spaceInfo } from "../../engine/story/spaces.mjs";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import type { SceneCheckpoint, ScenePick } from "./scene-playback";
import { SagaStrip } from "./story-strip";
import { SagaReceipt } from "./story-receipt";
import { sagaBackdrop, sagaNames, sagaPlaceName } from "./story-assets";
import { ROLL_MS, spaceName, optionView, boutPay, boutsAhead, namedPrizes, decisionOf, deskItemView, goldStarsOf, levelUpPreviews, logNotes, travelOf, travelTimes, type Decision, type LogEntry, type Option, type RunAction, type RunEnv, type RunState } from "./story-view.ts";
import { GambleWheel, type WheelDraw } from "./story-wheel";
import { dropAhead, measureAhead, quickFileBout, useOddsList } from "./story-odds";
import { tierUpAhead } from "./tier-up-ahead";
import { oddsChange } from "../../engine/story/odds.mjs";
import { sagaTable } from "./story-launch";
import { AutoContinueBar, runMerit, useStoryAutoContinue } from "./story-auto-continue";
import type { PopUpHold } from "./story-bout-return";
import { meritNote, payStoryAuto } from "./story-pay";
import type { Payroll } from "../career/career.ts";
import { recordFiling, type SealStep } from "../career/personnel";
import type { PersonnelFiling } from "../career/personnel-filing";
import { boutMerit, type BoutMerit } from "../result/finished-bouts.ts";
import { boutKey, STORY_REELS, wholeOpponentHp } from "./story-store";
import { AwaySlot } from "../career/away-slot";
import { besideAutoLine } from "./auto-took";
import { forgetStaleReelPosition, reelPosition } from "../mat/reel-position.ts";
import type { AutoReceipt } from "./story-bout-play";
import { autoChoreStep, autoPlayStep, recommendedOption } from "../../engine/story/sim.mjs";
import { autopilotPreset, decidesOn, whyStoryStopped } from "../../engine/story/autopilot-presets.mjs";
import { paced, readSagaPrefs, writeSagaPrefs, type SagaPrefs } from "./story-prefs";
import { sagaCuesFor, sagaHaptic, stampsSpace, type CueTiming } from "./story-foley";
import { playFoleyCues } from "../ui/paper-foley";
import "./story.css";
import { softFailure } from "../platform/soft-failure.ts";
import { keepStoredAside } from "../platform/unreadable-saves.ts";
import { SAGA_KEY } from "../../engine/story/saga.mjs";
import { chapterLabel } from "./story-chapter-label";
import { scrollPageTo } from "../ui/page-scroll";

const SagaStage = lazyWithRetry(() => import("./story-stage"));

export type BoutResult = { won: boolean; hpAfter: number; opponentHpAfter?: number; how?: "hand" | "watched" | "quick" | "sim" };
/** What filing a bout the computer played did: what it paid, and the step it made in the fighter's Personnel record. */
export type BoutFiled = { payroll: Payroll | null; seal: SealStep | null };
/** Files a bout's result into the run; a bout the computer played returns what that did (null when nothing was filed). */
export type BoutFile = (result: BoutResult) => BoutFiled | null | void;
export type BoutExtra = { failed?: () => void; foresee?: (result: BoutResult) => void; carryOn?: boolean };
type SagaPlayProps = {
  env: RunEnv;
  arcId: string;
  chapterId: string;
  seed: number;
  /** The run's action log so far (a saved run is seed + actions). */
  actions?: RunAction[];
  /** What the arc and the Saga carry in (engine createChapterRun `carry`). */
  carry?: Record<string, unknown>;
  still: boolean;
  /** After every action: the log and the state, for the save (app/story/story-store.ts). */
  onChange?: (actions: RunAction[], state: RunState) => void;
  /** Refuse a late simulation result when a saved run on another tab has already moved on. */
  canFileBout?: (actionCount: number) => boolean;
  sceneCheckpoint?: SceneCheckpoint;
  onSceneCheckpoint?: (checkpoint: SceneCheckpoint) => void;
  /** A bout to fight or watch as the protagonist; call `file` with the result when it is over. */
  /** `handback`: the bout taken over and left on the mat goes back to Ringside to finish (SM2-134). */
  /** `failed`: the bout could not be launched (Auto-continue's Brief view): its sheet comes back. */
  /** `foresee`: a watched bout's result, known when its reel opens (before it is filed), for work done ahead. */
  onBout: (bout: any, how: BoutWay, file: BoutFile, extra?: BoutExtra) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
  onExit: () => void;
  /** Where the receipt's main button goes (the next chapter, or the chapter list). */
  onNext?: () => void;
  nextLabel?: string;
  /** The Gold Stars the Saga granted when it filed the finished run (null until it is filed). */
  granted?: number | null;
  /** Whether filing a lost run added a Gold Star shard (null until it is filed). */
  shardFiled?: boolean | null;
  /** Shown on the receipt under the paper (the Keepsake pick after a won chapter). */
  receiptExtra?: ReactNode;
  /** The hand-off stamp this chapter was opened with ("Crossed Paths"): the intro scene's title. */
  stamp?: string | null;
  /** The bout waiting now is still on the mat, mid-fight: the bout card offers to go back to it. */
  boutOnMat?: boolean;
  onResumeBout?: () => void;
  /** The live bout pop-up holds a Story bout (playing it, or its result until Done): the board's sheets wait for it. */
  popUpHold?: PopUpHold;
};

/** How a bout is played: by hand (or restarted, or taken back), watched in Ringside, or by Auto-continue (onward, brief). */
export type BoutWay = "hand" | "restart" | "watched" | "handback" | "onward" | "brief";

type Anim = { from: string; path: string[]; at: number; tumbling: boolean } | null;
/** How long auto-play leaves the board still between its moves, so the player can read it and press Stop. */
const AUTO_PAUSE_MS = 600;
const WAIT_FOR_DECISION: Partial<Record<Decision["kind"], string>> = {
  keep: "Choose a die to keep.", branch: "Choose the next route.", scene: "Finish the scene to continue.",
  bout: "Choose how to play the bout.", choice: "Make the event choice.", levelUp: "Choose your tier-up perk.",
};

/** What the dock says while the live bout pop-up holds the run's bout. */
const POP_UP_WORDS: Record<NonNullable<PopUpHold>, string> = {
  playing: "Playing in the pop-up. The board carries on when Auto finishes the bout.",
  result: "Bout filed. Press Done in the pop-up to carry on.",
  ringside: "In Ringside. The board carries on when you close it.",
};

function useBoardClipping(active: boolean) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const board = frame?.querySelector<HTMLElement>(".saga-board");
    if (!active || !frame || !board) return;
    const measure = () => {
      const { paddingTop, paddingBottom } = getComputedStyle(frame);
      const room = frame.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
      // Measure the board against the empty window so adding the overview cannot create its own overflow.
      setClipped(board.offsetHeight > room + 1);
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(board);
    return () => observer.disconnect();
  }, [active]);
  return { frameRef, clipped };
}

/** The chapter's saved log replayed. A log that no longer replays starts over, the Saga holding it kept aside first (the player is told). */
function replayedRun(env: SagaPlayProps["env"], start: RunState, savedActions: RunAction[]): { state: RunState; actions: RunAction[] } {
  try { return { state: replay(env, start, savedActions), actions: [...savedActions] }; } catch (error) {
    softFailure("saga-chapter-start", error);
    keepStoredAside(SAGA_KEY, "Story Mode run");
    return { state: start, actions: [] };
  }
}

/** The decisions that open a sheet over the board (the bout sheet is counted where Auto-continue may take the bout). */
const CHORE_SHEETS = new Set(["choice", "levelUp", "branch"]);

/** The ticker a reopened chapter starts with: what the last bout it filed paid, if it paid. */
function openingNotes(savedActions: RunAction[]): string[] {
  const latest = savedActions.at(-1);
  const note = latest?.type === "boutResult" ? meritNote(latest.pay as BoutMerit | undefined) : null;
  return note ? [note] : [];
}

type Chore = NonNullable<ReturnType<typeof autoChoreStep>>["chore"];
type AutoStep = { action: RunAction; steered: NonNullable<ReturnType<typeof autoPlayStep>>["steered"] | null; chore?: Chore };

/**
 * What Auto does next on the board (framework §7): roll and keep (Auto-roll, Auto-path), and with Auto-continue the
 * gameplay stops too ("Auto plays the game, you read the story"; lead, Dec 22). The engine says what it may do; anything
 * it returns null for (a scene, an event) waits for the player.
 */
function autoStepFor(env: RunEnv, state: RunState, decision: Decision, prefs: { autoSteer: boolean; autoFight: boolean; autoEvents: boolean; autoPreset: string }): AutoStep | null {
  const played = decision.kind === "roll" || decision.kind === "keep" ? autoPlayStep(env, state, { steer: prefs.autoSteer }) : null;
  if (played || !prefs.autoFight) return played;
  return autoChoreStep(env, state, { events: prefs.autoEvents, decides: decidesOn(prefs.autoPreset) }) as AutoStep | null;
}

/** What the Autopilot's cue says while the board waits for the player: the one line of why it stopped, if any, then what to do. */
function waitWords(decision: Decision, why: string | null): string | undefined {
  const todo = WAIT_FOR_DECISION[decision.kind];
  return why ? `${why}. ${todo ?? "Your decision is open."}` : todo;
}

/**
 * Auto-continue's one line of why the board waits (content/story/autopilot-presets.json `why`): only when Auto-continue
 * itself would not move here (the engine returns no step, whatever holds the Autopilot for a moment), and Auto is not
 * fighting or moving the peg. Null otherwise.
 */
const stopWhy = (decision: Decision, waiting: boolean): string | null => waiting
  ? whyStoryStopped({ kind: decision.kind, boutKind: decision.kind === "bout" ? decision.bout?.kind : null, source: decision.kind === "choice" ? decision.pending?.source : null })
  : null;

/** The dock's line for what Auto just did, if it says anything: a steered keep, or a stop Auto took on Auto-continue. */
function autoNotes(next: AutoStep, decision: Decision, names: { space: (id: string) => string; tray: (at: number) => string }): string[] {
  if (next.steered) return [steeredNote(next.steered)];
  return next.chore ? [choreNote(next.chore, decision, names)] : [];
}

/** A stop Auto took on Auto-continue: "Auto took: Knee Pads", "Auto took the way to Lost Property". */
function choreNote(chore: Chore, decision: Decision, names: { space: (id: string) => string; tray: (at: number) => string }) {
  if (chore.kind === "pair") return `Auto took: ${chore.pair.map(names.tray).join(" + ")}`;
  if (chore.kind === "branch") return `Auto took the way to ${names.space(chore.to)}`;
  const option = decision.kind === "choice" || decision.kind === "levelUp" ? decision.options[chore.option]?.option : null;
  return `Auto took: ${option ? optionView(option, sagaNames).label : "the pick"}`;
}
/**
 * The bout whose reel may be reopened (the one on the board now, or null), and the reel place kept for any other bout
 * forgotten: one left by Brief, Quick-file, a hand fight, a lost or abandoned run, or a parked Night Shift.
 */
function useStoryReelKept(current: string | null) {
  useEffect(() => { forgetStaleReelPosition(STORY_REELS, current); }, [current]);
  return current;
}

/**
 * Auto-play's next move, played after its pause and held while the tab is hidden. Re-armed on every render (no
 * dependency list), so it always plays the move the latest board offers; `isCurrent` drops a move a newer run replaced.
 */
function useAutoPlayTimer(autoNext: AutoStep | null, timer: { current: number | undefined }, fast: boolean, isCurrent: () => boolean, play: (next: AutoStep) => void) {
  useEffect(() => {
    if (!autoNext) return;
    const schedule = () => {
      window.clearTimeout(timer.current);
      if (document.visibilityState === "hidden") return;
      timer.current = window.setTimeout(() => {
        if (document.visibilityState === "hidden" || !isCurrent()) return;
        play(autoNext);
      }, paced(AUTO_PAUSE_MS, fast));
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => { document.removeEventListener("visibilitychange", schedule); window.clearTimeout(timer.current); };
  }); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Where the peg is and what lies ahead (or where a kept die can land), with the toggle between the map and the dice. */
function MapOverview({ here, paths, landing, lit, boardId, expanded, onFocusChange, onToggle }: { here: string; paths: string[]; landing: boolean; lit: boolean; boardId: string; expanded: boolean; onFocusChange: (focused: boolean) => void; onToggle: () => void }) {
  return <div className="saga-map-overview" role="region" aria-label="Board overview">
    <div className="saga-map-position"><p><b>Here</b> {here}</p>
      {paths.length > 0 && <p className="saga-map-paths"><b>{landing ? "Landing options" : "Ahead"}</b> {paths.join(lit ? " · " : " → ")}</p>}
    </div>
    <button type="button" aria-expanded={expanded} aria-controls={boardId} onFocus={() => onFocusChange(true)} onBlur={() => onFocusChange(false)}
      onClick={onToggle}>{expanded ? "Back to dice" : "Expand map"}</button>
  </div>;
}

export function SagaChapterPlay({ env, arcId, chapterId, seed, actions: savedActions = [], carry, still, onChange, canFileBout, sceneCheckpoint, onSceneCheckpoint, onBout, onExit, onNext, nextLabel, granted = null, shardFiled = null, receiptExtra, stamp = null, boutOnMat = false, onResumeBout, popUpHold = null }: SagaPlayProps) {
  const start = useMemo(() => createChapterRun(env, { arcId, chapterId, seed, carry }), [env, arcId, chapterId, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const [run, setRun] = useState<{ state: RunState; actions: RunAction[] }>(() => replayedRun(env, start, savedActions));
  const [prefs, setPrefs] = useState<SagaPrefs>(readSagaPrefs);
  const { anim, animate, after } = useBoardAnimation(still, prefs.fast);
  const [notes, setNotes] = useState<string[]>(() => openingNotes(savedActions));
  const latestRun = useRef(run);
  const mounted = useRef(true);
  const autoTimer = useRef<number | undefined>(undefined);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [focusKeep, setFocusKeep] = useState<number | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  /** A finger or the focus is on the Autopilot control: auto-play holds its next move until it lets go. */
  const [autoHeld, setAutoHeld] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [mapToggleFocused, setMapToggleFocused] = useState(false);
  const boardId = useId();
  const [wheel, setWheel] = useState<WheelDraw | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const savePrefs = (next: SagaPrefs) => { window.clearTimeout(autoTimer.current); setPrefs(writeSagaPrefs(next)); };
  // A chapter opens at the top of the page, never at the scroll the last receipt or arc screen left behind.
  useEffect(() => { scrollPageTo(0); }, []);

  const described = useMemo(() => describe(env, run.state), [env, run.state]);
  const decision = useMemo(() => decisionOf(env, run.state), [env, run.state]);
  // While a throw waits to be kept, the bouts it can reach (and the boss) are measured ahead once the page is idle, so
  // a bout card usually opens on odds already known. Any change of state (the move landed, a reroll) first cancels
  // what was measured ahead and has not started; a bout card that asked for one has already brought it forward.
  useEffect(() => {
    dropAhead();
    if (decision.kind !== "keep") return;
    return whenIdle(() => measureAhead(boutsAhead(env, run.state), sagaTable()));
  }, [env, run.state, decision.kind]);
  const chapter = env.pkg.chapters.get(chapterId);
  const spaceOf = (id: string) => described.spaces.find((space: { id: string }) => space.id === id);
  const busy = anim !== null;
  const onBoard = decision.kind !== "over" || busy;
  const { frameRef, clipped } = useBoardClipping(onBoard);
  useBoardFocusGuard(frameRef, onBoard);

  /** Plays one engine action and animates what its log says happened. */
  const act = (action: RunAction) => {
    if (busy || !mounted.current || latestRun.current !== run) return;
    let result: { state: RunState; log: LogEntry[] };
    try { result = step(env, run.state, action); } catch (error) { softFailure("saga-step", error); return; }
    const actions = [...run.actions, action];
    const from = run.state.peg;
    const next = { state: result.state, actions };
    latestRun.current = next;
    setRun(next);
    onChange?.(actions, result.state);
    const pay = action.type === "boutResult" ? meritNote(action.pay as BoutMerit | undefined) : null;
    const recorded = action.type === "sceneDone" && Array.isArray(action.picks) && action.picks.length ? ["Choice recorded"] : [];
    setNotes([...(pay ? [pay] : []), ...recorded, ...logNotes(result.log, env)]);
    const drawn = result.log.find((entry) => entry.kind === "gamble");
    if (drawn && Array.isArray(drawn.shares)) setWheel({ label: String(drawn.label), index: Number(drawn.index), shares: drawn.shares as WheelDraw["shares"] });
    setFocusKeep(null);
    const timing = animate(from, result.log);
    playFoleyCues(sagaCuesFor(result.log, timing));
    if (stampsSpace(result.log)) after(timing.reveal, () => sagaHaptic(still));
  };

  const pegAt = anim ? (anim.at >= 0 ? anim.path[anim.at] : anim.from) : described.peg;
  const lights = busy ? [] : boardLights(decision, focusKeep);
  const nameOfSpace = (id: string) => { const space = spaceOf(id); return space?.label ?? spaceName(space?.kind ?? ""); };
  const paths = lights.length ? [...new Set(lights.map(({ id, die }) => `${die === "→" ? "" : `${die} → `}${nameOfSpace(id)}`))]
    : aheadOf(env, run.state, 2, pegAt).map(nameOfSpace);
  const dieName = (id: string) => env.pkg.dice.get(id)?.name ?? (id === "d6" ? "Plain die" : id);
  const trayName = (index: number) => dieName(run.state.tray[index]);
  const trayText = (index: number) => env.pkg.dice.get(run.state.tray[index])?.text;
  const wingLabel = (id: string) => { const wing = spaceOf(id)?.wing; return wing ? chapter?.board?.wings?.[wing]?.label ?? wing : null; };
  const curseLabels = described.strip.curses.map((id: string) => env.pkg.curses?.[id]?.label ?? id);

  /** Files a bout the computer played (Watch, Quick-file) into the run; its receipt pays Merit in the career (Story Mode
   *  always pays, never charged to the Timesheet). Returns that payroll, which Ringside's report shows, and the seal step,
   *  which with it makes the reel's payoff beat. */
  const fileAuto = (result: BoutResult & { receipt?: AutoReceipt | null; filing?: PersonnelFiling | null }, how: "watched" | "quick", extra: { odds?: number } = {}): BoutFiled | null => {
    if (decision.kind !== "bout" || busy || !mounted.current || latestRun.current !== run || canFileBout?.(run.actions.length) === false) return null;
    // Past the guards, so a bout this run already filed (another tab, a second path) pays and files nowhere twice.
    const seal = recordFiling(result.filing ?? null);
    const payroll = payStoryAuto(result.receipt);
    const pay = boutMerit(payroll);
    act({ ...autoResultAction(run.state, result, how), ...extra, ...(pay ? { pay } : {}) });
    return { payroll, seal };
  };
  // A watched bout's result is known when its reel opens: the tier-up it leads to (if any) is measured ahead, from a
  // copy of the run; nothing is shown before the bout ends.
  const foresee = (result: BoutResult) => { measureAhead(tierUpAhead(env, run.state, autoResultAction(run.state, result, "watched")), sagaTable()); };
  const sceneTitle = decision.kind === "scene" ? (decision.outcome ? "After the bout" : decision.intro ? stamp ?? "A new lead" : decision.vs ? "Before the bell" : decision.halt ? "Story stop" : "Scene") : "";
  const quickFile = (odds: { win: number }) => {
    if (decision.kind !== "bout" || quickBusy) return;
    setQuickBusy(true);
    quickFileBout(decision.bout, sagaTable())
      .then((result) => fileAuto(result, "quick", { odds: odds.win }))
      .catch((error) => { softFailure("saga-quick-file", error); return setNotes(["Quick-file could not run here: fight it or watch it"]); })
      .finally(() => setQuickBusy(false));
  };
  const sheetsOpen = !busy && !menu && !wheel && !popUpHold;
  const autoNext = prefs.autoRoll && sheetsOpen && !peek && !autoHeld && !mapExpanded ? autoStepFor(env, run.state, decision, prefs) : null;
  // A stop Auto is about to take shows no sheet: the dock's polite "Auto took" line says what happened.
  const choreSheets = sheetsOpen && !autoNext?.chore;
  useAutoPlayTimer(autoNext, autoTimer, prefs.fast, () => latestRun.current === run, (next) => {
    act(next.action);
    setNotes((now) => besideAutoLine(autoNotes(next, decision, { space: nameOfSpace, tray: trayName }), now));
  });
  const reelKey = useStoryReelKept(decision.kind === "bout" ? boutKey({ chapterId, seed, actions: run.actions }) : null);
  const chain = useStoryAutoContinue({ on: prefs.autoFight, preset: prefs.autoPreset, view: prefs.fightView, decision, ready: sheetsOpen && !peek && !autoHeld && !quickBusy, onMat: boutOnMat, step: run.actions.length,
    fight: (bout, view, failed) => onBout(bout, view === "brief" ? "brief" : "onward", (result) => fileAuto(result, "watched"), { failed, foresee }), onStop: () => savePrefs({ ...prefs, autoFight: false }) });
  const why = stopWhy(decision, prefs.autoFight && !busy && !chain.takesBout && !popUpHold && !autoStepFor(env, run.state, decision, prefs));
  // A sheet shortens the board on a phone, and the ticker at the board's foot would sit over its Here / Ahead line: while
  // any sheet is up the ticker steps out of sight (its words are still read out by the live line below).
  const sheetUp = Boolean(peek || menu) || (choreSheets && CHORE_SHEETS.has(decision.kind)) || (sheetsOpen && (decision.kind === "scene" || (decision.kind === "bout" && !chain.takesBout)));
  // After every hook: an earlier return changes the hook count when a bout ends the run, blanking the app (story-1).
  if (!onBoard) {
    return <main className={`saga-screen is-receipt${still ? " is-still" : ""}`}>
      <SagaReceipt env={env} state={run.state} granted={granted} shardFiled={shardFiled} nextLabel={nextLabel ?? "Back to the chapters"} onNext={onNext ?? onExit} onBoard={onNext ? onExit : undefined} extra={receiptExtra} covered={Boolean(popUpHold)} />
    </main>;
  }
  return <main className={`saga-screen${still ? " is-still" : ""}${prefs.fast ? " is-fast" : ""}${mapExpanded ? " is-map-expanded" : ""}`}>
    <SagaStrip chapterLabel={chapterLabel(env.pkg.arcs.get(arcId)?.chapters ?? [], chapterId, chapter?.title ?? chapterId)} strip={{ ...described.strip, curses: curseLabels }} objective={described.objective} gate={described.gate} loan={sagaNames.fighter(run.state.protagonistId)}
      onMenu={() => { window.clearTimeout(autoTimer.current); setMenu(true); }} />
    <AwaySlot at="board" step={run.actions.length} /><div className="saga-board-wrap" ref={frameRef}>
      {(clipped || mapExpanded || mapToggleFocused) && <MapOverview here={nameOfSpace(pegAt)} paths={paths} landing={decision.kind === "keep" && lights.length > 0} lit={lights.length > 0} boardId={boardId} expanded={mapExpanded}
        onFocusChange={setMapToggleFocused} onToggle={() => { window.clearTimeout(autoTimer.current); setMapExpanded((expanded) => !expanded); }} />}
      <SagaBoard id={boardId} env={env} described={described} state={run.state} pegAt={pegAt} hopMs={still ? 0 : paced(ROLL_MS.hop, prefs.fast)} lights={lights} protagonistId={run.state.protagonistId} autopilot={prefs.autoRoll} fast={prefs.fast}
        onSpace={(id) => { if (!busy) { window.clearTimeout(autoTimer.current); setPeek(id); } }} />
      {notes.length > 0 && !sheetUp && <p className="saga-ticker" aria-hidden="true">{notes.join(" · ")}</p>}
      <p className="sr-only" aria-live="polite">{notes.join(" · ")}</p>
    </div>{/* Pinned Stop bar while Autopilot runs (saga-stopbar.tsx). */}<StopAutopilot on={prefs.autoRoll} busy={busy} why={why} onStop={() => savePrefs({ ...prefs, autoRoll: false, autoSteer: false })} />
    <footer className="saga-dock"><StopSlot /><AwaySlot at="dock" step={run.actions.length} />
      {/* Always mounted while the run is on the board: rolls, hops and sheets never take it away (owner, Dec 12). */}
      <Autopilot mode={autopilotMode({ roll: prefs.autoRoll, steer: prefs.autoSteer, fight: prefs.autoFight })} running={Boolean(autoNext) || (prefs.autoRoll && busy) || chain.takesBout} waitsFor={popUpHold ? POP_UP_WORDS[popUpHold] : waitWords(decision, why)} continueLine={autopilotPreset(prefs.autoPreset).line}
        onHold={(held) => { if (held) window.clearTimeout(autoTimer.current); setAutoHeld(held); }}
        onChange={(mode) => { const next = autopilotPrefs(mode); savePrefs({ ...prefs, autoRoll: next.roll, autoSteer: next.steer, autoFight: next.fight }); }} />
      {prefs.autoFight && <AutoContinueBar view={prefs.fightView} onView={(fightView) => savePrefs({ ...prefs, fightView })} merit={runMerit(run.actions)}
        events={prefs.autoEvents} onEvents={(autoEvents) => savePrefs({ ...prefs, autoEvents })} preset={prefs.autoPreset} onPreset={(autoPreset) => savePrefs({ ...prefs, autoPreset })} />}
      {popUpHold ? <p className="saga-dock-wait" role="status">{POP_UP_WORDS[popUpHold]}</p>
        : (decision.kind === "roll" || decision.kind === "keep") ? <SagaDice decision={decision} pocket={described.strip.pocket} pocketNames={run.state.pocket.map((entry: { die: string }) => dieName(entry.die))} dieName={dieName} trayName={trayName} trayText={trayText} space={spaceOf} tumbling={Boolean(anim?.tumbling)} busy={busy && !anim?.tumbling} onAct={act} onFocusKeep={setFocusKeep}
          auto={{ steer: prefs.autoSteer, running: Boolean(autoNext) }} />
        : <p className="saga-dock-wait">{busy ? "Moving…" : chain.takesBout ? "Auto is fighting this bout." : decision.kind === "bout" ? "A bout is waiting." : "Your decision is open."}</p>}
    </footer>
    {choreSheets && decision.kind === "choice" && <ChoiceSheet key={run.actions.length} decision={decision} env={env} onChoose={(option) => act({ type: "choose", option })}
      recommended={prefs.autoFight && decision.pending.source === "event" ? recommendedOption(env, run.state) : null} />}
    {choreSheets && decision.kind === "levelUp" && <LevelUpWithOdds key={run.actions.length} env={env} state={run.state} decision={decision} onChoose={(option) => act({ type: "choose", option })} />}
    {choreSheets && decision.kind === "branch" && <BranchSheet key={run.actions.length} decision={decision} space={spaceOf} onPick={(to) => act({ type: "branch", to })} />}
    {sheetsOpen && decision.kind === "bout" && !chain.takesBout && <BoutSheet key={run.actions.length} decision={decision} scene={boutScene(env, chapterId, decision.bout?.scene)}
      pay={boutPay(decision.bout, goldStarsOf(chapter))} prizes={namedPrizes(env, decision.bout?.named, sagaNames)} quickBusy={quickBusy} onQuick={quickFile} reopenWatch={Boolean(reelKey && reelPosition(STORY_REELS, reelKey))}
      onResume={boutOnMat ? onResumeBout : undefined}
      onFight={(restart) => onBout(decision.bout, restart ? "restart" : "hand", (result) => act({ type: "boutResult", how: "hand", ...result }))}
      onWatch={() => onBout(decision.bout, "watched", (result) => fileAuto(result, "watched"), { foresee, carryOn: prefs.autoFight })}
      onHandBack={boutOnMat ? () => onBout(decision.bout, "handback", (result) => fileAuto(result, "watched"), { foresee }) : undefined} />}
    {sheetsOpen && decision.kind === "scene" && <Suspense fallback={<p className="saga-note" role="status">Opening scene…</p>}><SagaStage key={run.actions.length} env={env} state={run.state} sceneId={decision.scene} still={still} fast={prefs.fast} title={sceneTitle}
      checkpoint={sceneCheckpoint} onCheckpoint={onSceneCheckpoint} onLeave={onExit}
      onDone={(picks: ScenePick[]) => act({ type: "sceneDone", picks })} /></Suspense>}
    {wheel && !busy && <GambleWheel draw={wheel} still={still} fast={prefs.fast} onDone={() => setWheel(null)} />}
    {peek && !busy && <SpaceSheet info={spaceInfo(env, run.state, peek)} wingLabel={wingLabel(peek)} onClose={() => { const at = peek; setPeek(null); window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-space="${CSS.escape(at)}"]`)?.focus()); }} />}
    {menu && <MenuSheet chapterTitle={chapter?.title ?? chapterId} loan={sagaNames.fighter(run.state.protagonistId)} onResume={() => { setMenu(false); window.requestAnimationFrame(() => document.querySelector<HTMLElement>(".saga-strip .saga-icon-button")?.focus()); }} onExit={onExit} fast={prefs.fast} onFast={(fast) => savePrefs({ ...prefs, fast })}
      inventory={<DeskItems env={env} ids={described.strip.deskItems} capacity={described.strip.deskItemCap} />} />}
  </main>;
}

function DeskItems({ env, ids, capacity }: { env: RunEnv; ids: string[]; capacity: number }) {
  return <details className="saga-decks">
    <summary><b>Desk Items</b> <span>{ids.length}/{capacity}</span></summary>
    <p className="saga-note">Desk Items apply when picked up. Win the chapter to carry one as a Keepsake.</p>
    {ids.map((id) => {
      const { name, effects } = deskItemView(env, id, sagaNames);
      return <p key={id} className="saga-note"><b>{name}</b>{effects.length ? ` · ${effects.join(" · ")}` : ""}</p>;
    })}
  </details>;
}

/**
 * The board's animation: the throw tumbles, then the peg hops along the journey, then the space is revealed (instant
 * when still). `animate` returns when each of those happens, for the Foley to keep time with; `after` schedules a
 * follow-up on the same clock (cleared with it when the next action animates or the screen closes).
 */
function useBoardAnimation(still: boolean, fast: boolean) {
  const [anim, setAnim] = useState<Anim>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  const after = (ms: number, run: () => void) => { timers.current.push(window.setTimeout(run, ms)); };
  const animate = (from: string, log: LogEntry[]): CueTiming => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    const threw = log.some((entry) => entry.kind === "throw");
    const path = travelOf(log).path;
    if (still || (!threw && !path.length)) { setAnim(null); return { tumble: 0, hops: path.map(() => 0), reveal: 0 }; }
    const tumble = threw ? paced(ROLL_MS.tumble, fast) : 0;
    const base = travelTimes(path.length, still);
    const times = { hops: base.hops.map((ms) => paced(ms, fast)), reveal: paced(base.reveal, fast) };
    setAnim({ from, path, at: -1, tumbling: threw });
    after(tumble, () => setAnim((now) => now && { ...now, tumbling: false }));
    times.hops.forEach((ms, index) => after(tumble + ms, () => setAnim((now) => now && { ...now, at: index })));
    after(tumble + (path.length ? times.reveal : 0), () => setAnim(null));
    return { tumble, hops: times.hops.map((ms) => tumble + ms), reveal: tumble + (path.length ? times.reveal : 0) };
  };
  return { anim, animate, after };
}

/** The spaces lit on the board for a decision: each landing of a die to keep (numbered), or each way at a branch. */
function boardLights(decision: Decision, focusKeep: number | null): BoardLight[] {
  if (decision.kind === "keep") {
    // A die whose face you pick lights every face's landing, numbered; any other die lights its one landing.
    return decision.keeps.flatMap((keep) => (keep.faces.length ? keep.faces.map((face) => ({ steps: face.steps as number | null, landing: face.landing })) : [{ steps: keep.steps, landing: keep.landing }])
      .filter((entry) => entry.landing.at).map((entry) => ({ id: entry.landing.at!, die: entry.steps ?? keep.label ?? "?", stop: entry.landing.stop, focus: focusKeep === keep.index })));
  }
  return decision.kind === "branch" ? decision.options.map((id) => ({ id, die: "→", stop: "land", focus: false })) : [];
}

/** The ticker line when Autopilot chose the path. */
const steeredNote = (steered: { steps?: number | null; kind?: string | null }) =>
  `Autopilot kept ${steered.steps ?? "the wheel"}${steered.kind ? ` (${spaceName(steered.kind)})` : ""}`;

/** The scene a bout opens with, for the bout card's scene card: its backdrop (or the placeholder) and its place. */
function boutScene(env: RunEnv, chapterId: string, sceneId: string | null | undefined) {
  const chapter = env.pkg.chapters.get(chapterId);
  const scene = sceneId ? chapter?.script?.scenes?.[sceneId] : null;
  const place = scene?.backdrop ?? chapter?.location ?? null;
  return { art: sagaBackdrop(place), place: place ? sagaPlaceName(place) : chapter?.title ?? "" };
}

/** The engine action that files a bout the computer played: HP kept within the run's maximum, whole numbers. */
function autoResultAction(state: RunState, result: BoutResult, how: "watched" | "quick"): RunAction {
  return { type: "boutResult", how, won: result.won, hpAfter: Math.max(0, Math.min(state.maxHp, Math.round(result.hpAfter))), ...wholeOpponentHp(result.opponentHpAfter) };
}

/** Runs `work` when the browser is idle (or soon, where it cannot say); returns the cancel. */
function whenIdle(work: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") { const handle = window.requestIdleCallback(work, { timeout: 600 }); return () => window.cancelIdleCallback(handle); }
  const timer = window.setTimeout(work, 50);
  return () => window.clearTimeout(timer);
}

/**
 * The tier-up with each pick's boss-odds change (framework S7, SM2-235): the engine deals the boss as it stands and as
 * it would stand after each pick; the odds worker measures them all in one batch; the sheet prints "boss 48% → 55%",
 * or "boss odds unavailable" for a pick whose measure failed.
 */
function LevelUpWithOdds({ env, state, decision, onChoose }: { env: RunEnv; state: RunState; decision: Extract<Decision, { kind: "levelUp" }>; onChoose: (index: number) => void }) {
  const previews = useMemo(() => levelUpPreviews(env, state, decision.options), [env, state, decision.options]);
  const { odds: [before, ...after], failed: [beforeFailed, ...afterFailed] } = useOddsList([previews.before, ...previews.after], sagaTable());
  const odds = (option: Option) => {
    const at = decision.options.findIndex((entry) => entry.option === option);
    if (at < 0 || !previews.after[at]) return null;
    if (beforeFailed || afterFailed[at]) return "boss odds unavailable";
    return oddsChange(before, after[at]) ?? "boss odds: measuring…";
  };
  return <LevelUpSheet decision={decision} odds={odds} onChoose={onChoose} />;
}
