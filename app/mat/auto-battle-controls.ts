// The mat's side of Auto battle and Take over (docs/auto-battle-plan.md §3.5, §3.6, §3.8, §3.11): the one place the
// mat reaches the engine session's seat controllers, the pace and speed of Auto play, the words the mat says when the
// seat changes hands, the Auto marks in the fight log and the Merit split line. Framework-free, so it is tested in Node.
//
// The session API (controllerOf, setController, canAuto, stepBots({ pace }), runToEnd, restart, turnSplit) is read
// through `AutoCapableSession`, with every Auto method optional: a session without them simply offers no Auto, so the
// mat never depends on the engine half being further along than it is.
import { autoStyleById, autoStyles, AUTO_STYLES, type AutoStyle } from "./auto-styles.ts";
import { controllerPolicies } from "../../engine/seat-control.mjs";
import { cloneGame } from "../../engine/game-clone.mjs";
import { handBack } from "../../engine/bout/control.mjs";
import type { EngineAction, EngineEvent, EngineGame, EnginePending } from "./engine-session.ts";
import type { FightLogEntry } from "./fight-log.ts";
import type { TurnSplit } from "../result/merit-split.ts";
import { saveKey, saveStorage } from "../platform/save-store.ts";
import { autoStyleRecord, legacyAutoStyleRecord } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { BOT_THINK_MS } from "./pose-sequence.ts";

/** The calls these records need; app/platform/save-store.ts provides them in the browser, a test hands in its own. */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// ---------- The session, as the mat uses it ----------

type AutoController = { kind: "person" } | { kind: "auto"; style: string } | { kind: "computer" };
export type { TurnSplit } from "../result/merit-split.ts";
type PolicyLike = { chooseAction(game: EngineGame, legal: EngineAction[]): EngineAction; chooseChoice(game: EngineGame, pending: EnginePending): { optionId: string } };

/** What the mat needs from EngineSession. The Auto members are optional so an older session offers no Auto. */
export type AutoCapableSession = {
  readonly game: EngineGame;
  readonly decisions: readonly unknown[];
  readonly over: boolean;
  waitingOn(): number | null;
  stepBots(options?: number | { maxSteps?: number; pace?: "beat" | "decision" }): EngineEvent[];
  controllerOf?(seat: number): AutoController;
  setController?(seat: number, controller: AutoController): boolean;
  canAuto?(seat: number): boolean;
  personToAct?(): boolean;
  runToEnd?(limit?: number): boolean;
  steer?(seat: number, controller: AutoController): boolean;
  turnSplit?(seat?: number): TurnSplit;
  readonly control?: readonly { at: number; seat: number; controller: AutoController }[];
};

export const PERSON: AutoController = { kind: "person" };
export const isAutoController = (controller: AutoController | null | undefined): controller is { kind: "auto"; style: string } => controller?.kind === "auto";

/** Whether this match lets its player hand `seat` to Auto right now. */
export const autoAllowed = (session: AutoCapableSession, seat: number) => Boolean(session.canAuto && session.setController && session.controllerOf && session.canAuto(seat));

/** The Auto style playing `seat`, or null while a person (or nobody on Auto) holds it. */
export function autoStyleOf(session: AutoCapableSession, seat: number): AutoStyle | null {
  const controller = session.controllerOf?.(seat);
  return isAutoController(controller) ? autoStyleById(controller.style) : null;
}

/**
 * Hand the seat over: the one call behind the mat's Auto button and every Hand back (docs/auto-play.md §4). With a
 * style, Auto plays the seat in it. With none, the seat goes back to the judgement it had before its person took it over
 * (Story's "Hand back to Ringside": the computer it was watched with, or the Auto style it was handed to). Returns
 * whether the seat is now out of its person's hands.
 */
export function handToAuto(session: AutoCapableSession, seat: number, styleId?: string) {
  if (styleId === undefined) return Boolean(session.steer && !session.over && handBack(session, seat));
  if (!autoAllowed(session, seat)) return false;
  return Boolean(session.setController!(seat, { kind: "auto", style: autoStyleById(styleId).id }));
}

/**
 * "Let Auto play" from a decision sheet (it covers the AUTO button): the answer the engine gives by default to a
 * decision waiting on `seat`, the one the mat files before Auto takes the seat. Null when nothing waits on the seat.
 */
export function defaultAnswerFor(session: AutoCapableSession, seat: number): string | null {
  return !session.over && session.game.pendingChoice?.playerId === seat ? session.game.defaultChoice().optionId : null;
}

/** Take the seat back, in exactly the position Auto left it (Take over from here). */
export function takeSeatBack(session: AutoCapableSession, seat: number) {
  return Boolean(session.setController?.(seat, PERSON));
}

/** Whether the game waits on a seat a person is playing (Auto never answers it). */
export function personToAct(session: AutoCapableSession, seat: number) {
  if (session.personToAct) return session.personToAct();
  return session.waitingOn() === seat;
}

/** One paced step: every seat a person is not playing moves, stopping after each Auto decision and at each visible beat. */
export const stepPaced = (session: AutoCapableSession) => session.stepBots({ pace: "decision" });

/** Skip to result: play on at once until the match ends (or, if Auto was switched off meanwhile, a person must act). */
export const skipToResult = (session: AutoCapableSession) => session.runToEnd ? session.runToEnd() : session.over;

/** The share of turns Auto played, for the Merit split and the Assisted mark. */
export const turnSplitOf = (session: AutoCapableSession, seat: number): TurnSplit => session.turnSplit?.(seat) ?? { turns: 0, autoTurns: 0 };

// ---------- The card Auto is about to play (it stands up out of the fan first) ----------

let previewPolicy: ((controller: AutoController) => PolicyLike) | null = null;

/**
 * The hand card Auto's next decision for `seat` will play, read on a private copy of the table so the real game never
 * moves. Policies are pure functions of the table (engine/bots/difficulty.mjs chance() never advances the RNG), so this is
 * the card the session's own step will play. Null when Auto is not to act or its next decision plays no hand card.
 */
export function autoNextCard(session: AutoCapableSession, seat: number): string | null {
  const style = autoStyleOf(session, seat);
  if (!style || session.over || session.waitingOn() !== seat) return null;
  try {
    previewPolicy ??= controllerPolicies({ computer: null, styles: AUTO_STYLES }) as (controller: AutoController) => PolicyLike;
    const policy = previewPolicy({ kind: "auto", style: style.id });
    const copy = cloneGame(session.game) as EngineGame;
    // The policy's coin flips read the recorded event count (the log less its shuffle reports); the copy starts with an
    // empty log and no shuffles counted, so give it the same log and the same count.
    (copy as { events: EngineEvent[] }).events = session.game.events.slice();
    const counted = (session.game as { shuffleStats?: unknown }).shuffleStats;
    if (counted) (copy as { shuffleStats?: unknown }).shuffleStats = structuredClone(counted);
    const hand = new Set(session.game.players[seat]?.hand.map((card) => card.instanceId));
    const pending = copy.pendingChoice;
    const picked = pending ? policy.chooseChoice(copy, pending).optionId : policy.chooseAction(copy, copy.getLegalActions(seat) as EngineAction[])?.cardId;
    return picked && hand.has(picked) ? picked : null;
  } catch (error) { softFailure("auto-next-card-preview", error);
    return null; // A preview is a courtesy: Auto still plays on its step.
  }
}

// ---------- Pace and speed (§3.6) ----------

export type AutoSpeed = 1 | 2 | 4;
export const AUTO_SPEEDS: readonly AutoSpeed[] = [1, 2, 4];
/** One Auto decision at 1×: the chosen card stands up for AUTO_STAND_MS, then it is played. */
export const AUTO_BEAT_MS = 900;
export const AUTO_STAND_MS = 400;
/** The computer opponent's own floor between moves is the mat's quiet-step think (BOT_THINK_MS), divided by the speed. */

/**
 * How long the mat waits before the next step while Auto holds the seat. Auto's own step waits a whole Auto beat; the
 * opponent's waits its usual floor; either waits for the moment on screen (`beatLeft`, already shortened by the speed)
 * plus the gap after it. Every wait is divided by the speed.
 */
export function autoWait({ speed, beatLeft, gap, autoToAct }: { speed: AutoSpeed; beatLeft: number; gap: number; autoToAct: boolean }) {
  const floor = (autoToAct ? AUTO_BEAT_MS : BOT_THINK_MS) / speed;
  return Math.round(Math.max(floor, Math.max(0, beatLeft) + gap / speed));
}

/** A beat's length on screen at this speed (the mat's hits, blocks and K.O. play faster at 2× and 4×). */
export const beatAtSpeed = (ms: number, speed: AutoSpeed) => Math.round(ms / speed);

// ---------- Per-viewer and per-player memory (the device save store, never required) ----------

const SPEED_KEY = saveKey("auto-speed");

/** The device's save store (app/platform/save-store.ts): every record goes through the adapter and is listed in app/platform/save-manifest.ts. */
const browserStorage = (): Store | null => saveStorage;

export function readAutoSpeed(storage: Store | null = browserStorage()): AutoSpeed {
  try {
    const value = Number(storage?.getItem(SPEED_KEY));
    return (AUTO_SPEEDS as readonly number[]).includes(value) ? value as AutoSpeed : 1;
  } catch { return 1; }
}

export function writeAutoSpeed(speed: AutoSpeed, storage: Store | null = browserStorage()) {
  try { storage?.setItem(SPEED_KEY, String(speed)); } catch { /* storage blocked: the speed lasts this visit */ }
}

/** The style this player used last (per career profile), or the styles file's default. A copy under the old name
    (`auto-style:<profile>`, which the cloud refuses) is moved to the new one the first time it is read. */
export function readAutoStyle(player: string, storage: Store | null = browserStorage()): AutoStyle {
  try {
    const kept = storage?.getItem(saveKey(autoStyleRecord(player)));
    if (kept != null) return autoStyleById(kept);
    const legacy = storage?.getItem(saveKey(legacyAutoStyleRecord(player)));
    if (legacy == null) return autoStyleById(undefined);
    try {
      storage!.setItem(saveKey(autoStyleRecord(player)), legacy);
      if (storage!.getItem(saveKey(autoStyleRecord(player))) === legacy) storage!.removeItem(saveKey(legacyAutoStyleRecord(player)));
    } catch { /* storage full or blocked: the old copy stays and is read again next time */ }
    return autoStyleById(legacy);
  } catch { return autoStyleById(undefined); }
}

export function writeAutoStyle(player: string, styleId: string, storage: Store | null = browserStorage()) {
  try { storage?.setItem(saveKey(autoStyleRecord(player)), autoStyleById(styleId).id); } catch { /* storage blocked */ }
}

export { autoStyles, autoStyleById, type AutoStyle };

// ---------- Words (§3.11) ----------

export const AUTO_WORDS = {
  sheetEyebrow: "Hand the fight to Auto",
  sheetTitle: "How should it fight?",
  start: "Start Auto",
  takeOver: "Take over",
  fromHere: "Take over from here",
  fromHereNote: "You have the seat this instant, exactly where Auto left it.",
  fromStart: "Start this bout over",
  fromStartNote: "The same fighters from the first bell, freshly shuffled, with you playing. The bout so far counts as a forfeit.",
  restartConfirm: "Start this bout over? What Auto did is thrown away.",
  skip: "Skip to result",
  youHaveSeat: "You have the seat.",
  restarted: "Bout started over with a fresh shuffle.",
  skipping: "Skipping to the result.",
  leaveEyebrow: "Hand it to Auto and go",
  leaveNote: "Auto plays on from exactly where you are in a pop-up you can take anywhere. Take over from it at any time.",
  handOff: "Hand it over and go",
  leaveTitle: "Leave the mat?",
  leaveHandOff: "Hand it to Auto and go",
  leaveKeep: "Keep it for later",
  leaveKeepNote: "The match is saved just as it is. Open Play to pick it up again.",
  leaveAbandon: "Abandon this match",
  leaveAbandonNote: "The match is thrown away and nothing is filed.",
  leaveStay: "Stay on the mat",
} as const;

/**
 * The Leave sheet's note under "Hand it to Auto and go": Auto plays on in the pop-up (docs/auto-battle-reel-plan.md), or
 * picks up there in a style chosen next.
 */
export const handOffNote = (style: AutoStyle | null) => style
  ? `Auto plays on in ${style.name} style in a pop-up while you do other things. Take over from it at any time.`
  : "Pick a style; Auto plays on from here in a pop-up while you do other things.";

export const autoHasSeat = (style: AutoStyle) => `Auto has your seat: ${style.name} style.`;
export const speedWords = (speed: AutoSpeed) => `Speed ${speed}×.`;
/** The AUTO button's accessible name: what it does now. */
export const autoButtonName = (style: AutoStyle | null) => style ? `Auto is playing your seat, ${style.name}. Take over` : "Auto battle: hand your seat to Auto";
/** The tape across the Take over bar. */
export const autoTape = (style: AutoStyle) => `Auto · ${style.name}`;

// ---------- The Merit split (§3.8): app/result/merit-split.ts, so the payroll can word it without loading the mat ----------

export { meritRate, meritSplitWords, percentWords } from "../result/merit-split.ts";

// ---------- Who held the seat when (the fight log's Auto marks) ----------

/** A change of hands, placed in the game's event log: from event number `event` on, the seat is played by `controller`. */
export type SeatSwitch = { event: number; seat: number; controller: AutoController };

/** The switch to record when the mat hands the seat over (the event log's length at that moment). */
export const switchNow = (session: AutoCapableSession, seat: number, controller: AutoController): SeatSwitch => ({ event: session.game.events.length, seat, controller });

/**
 * A restored save's switches, placed in its event log. The control log is keyed by decision number; `eventsAtDecision`
 * is the event log's length before each decision (and after the last), read off one replay (`eventCounts`).
 */
export function switchesFromControl(control: readonly { at: number; seat: number; controller: AutoController }[], eventsAtDecision: readonly number[]): SeatSwitch[] {
  return control.map((entry) => ({ event: eventsAtDecision[Math.min(entry.at, eventsAtDecision.length - 1)] ?? 0, seat: entry.seat, controller: entry.controller }));
}

/** A replayable session: what eventCounts needs to read each decision's place in the event log. */
type Replayable = { readonly game: { readonly events: readonly unknown[] }; act(action: never): boolean; choose(optionId: string): boolean };
type SavedLike = { decisions: readonly ({ kind: "action"; action: unknown } | { kind: "choice"; optionId: string })[] };

/**
 * The event log's length before each decision of a save, and after the last: the save's decisions replayed one by one
 * on `fresh` (a session restored from the same save with no decisions). Only needed for a save that has a control log.
 */
export function eventCounts(saved: SavedLike, fresh: Replayable | null): number[] {
  if (!fresh) return [];
  const counts = [fresh.game.events.length];
  for (const decision of saved.decisions) {
    const applied = decision.kind === "choice" ? fresh.choose(decision.optionId) : fresh.act(decision.action as never);
    if (!applied) break;
    counts.push(fresh.game.events.length);
  }
  return counts;
}

/** Who held `seat` at event number `event`. */
export function holderAt(switches: readonly SeatSwitch[], seat: number, event: number): AutoController {
  let holder: AutoController = PERSON;
  for (const entry of switches) if (entry.seat === seat && entry.event <= event) holder = entry.controller;
  return holder;
}

export type AutoLogLine = { key: string; line: string; auto: boolean; kind: "play" | "switch" };

/**
 * The fight log with Auto's plays marked and the changes of hands noted, newest first. A play is Auto's when the
 * seat's person had handed it to Auto at that moment and the line records the seat's own choice.
 */
export function autoFightLog(entries: readonly FightLogEntry[], switches: readonly SeatSwitch[], seat: number): AutoLogLine[] {
  const mine = switches.filter((entry) => entry.seat === seat);
  const notes: AutoLogLine[] = mine.map((entry, index) => ({ key: `switch-${index}-${entry.event}`, line: isAutoController(entry.controller) ? `Auto took your seat (${autoStyleById(entry.controller.style).name}).` : "You took your seat back.", auto: isAutoController(entry.controller), kind: "switch" as const }));
  const plays: (AutoLogLine & { at: number })[] = entries.map((entry) => ({ key: `event-${entry.at}`, line: entry.line, auto: entry.seats.includes(seat) && isAutoController(holderAt(mine, seat, entry.at)), kind: "play" as const, at: entry.at }));
  // Newest first: a switch sits just above the first event that happened after it.
  const merged: AutoLogLine[] = [];
  const pending = mine.map((entry, index) => ({ event: entry.event, note: notes[index] })).sort((left, right) => right.event - left.event);
  for (const play of plays) {
    while (pending.length && pending[0].event > play.at) merged.push(pending.shift()!.note);
    merged.push({ key: play.key, line: play.line, auto: play.auto, kind: play.kind });
  }
  const oldest = plays.at(-1)?.at ?? -1;
  for (const rest of pending) if (rest.event > oldest || !plays.length) merged.push(rest.note);
  return merged;
}
