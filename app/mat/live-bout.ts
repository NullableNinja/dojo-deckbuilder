// The one auto-bout host (docs/auto-play.md §6; docs/auto-battle-reel-plan.md §3.1–3.8). Today it hosts the live bout:
// a match handed to Auto and left keeps playing in the app shell's pop-up, at the mat's pace, until it ends, the player
// takes it back, or the page is hidden too long. This is the same EngineSession object the mat was playing, moved here
// without a copy, a save or a replay; the pop-up only reads it (app/mat/live-reel.ts). A mode plugs in through its
// BoutMode adapter (app/mat/auto-bout-host.ts): how the result files and whether Take over and Hand back are offered. Framework-free: the clock, the stores and the filing are handed in, so Node tests drive it
// without timers, and React reads it with useSyncExternalStore (subscribe / snapshot).
import { autoStyleOf, autoWait, personToAct, readAutoSpeed, skipToResult, speedWords, stepPaced, takeSeatBack, writeAutoSpeed, type AutoSpeed, type AutoStyle } from "./auto-battle-controls.ts";
import { clearFinishedAway, keepFinishedAway, LIVE_BOUT_EVENT, type FinishedAway } from "./auto-finished.ts";
import { readDuelSave, updateDuelSave } from "./duel-save.ts";
import { resumableSave } from "./resumable-save.ts";
import { AWAY_GRACE_MS, AwayClock, finishedAwayOf, markUnattended, playsToEnd } from "./auto-runner.ts";
import { BEAT_MS, type ReelBeat } from "./bout-reel.ts";
import { EngineSession, type SavedSession } from "./engine-session.ts";
import { popUpMode, summaryOf, type BoutMode } from "./auto-bout-host.ts";
import { bystanders, chipLine, finishBeat, keyMoments, liveBeats, NOTHING_TOLD, resultMoment, stageFighter, stageHp, stagePair, type MomentsTold, type StageFighter, type StagePair } from "./live-reel.ts";
import { fightLogEntries } from "./fight-log.ts";
import { browserDeps, fileFinishedMatch, type FiledMatch } from "../result/match-filing.ts";
import { BEAT_GAP_MS } from "./pose-sequence.ts";
import { matchLabelOf } from "./saved-match.ts";
import { saveStorage, visitStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

import { saveKey } from "../platform/save-manifest.ts";
/** The calls these records need; app/platform/save-store.ts provides them in the browser, a test hands in its own. */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

type LiveStatus = "idle" | "playing" | "finished";
/** Open: the pop-up. Small: the docked chip. */
type LiveView = "open" | "small";
/** How the bout reached the pop-up: the Leave sheet, leaving the mat another way, or a reload. */
export type LiveOrigin = "leave" | "back" | "boot";
/** How the bout goes back to the mat: the seat to the player at once, or Auto still playing. */
export type ReleaseMode = "take-over" | "watch";

export type LiveSnapshot = {
  readonly status: LiveStatus;
  readonly view: LiveView;
  readonly origin: LiveOrigin | null;
  readonly speed: AutoSpeed;
  readonly style: AutoStyle | null;
  /** What the match is called (Quick Duel, Daily Bout...). */
  readonly label: string;
  readonly round: number;
  readonly fighters: readonly [StageFighter, StageFighter] | null;
  /** The beat on show (null between beats), the HP before it lands and after. */
  readonly beat: ReelBeat | null;
  readonly beatKey: number;
  readonly hpBefore: readonly [number, number];
  readonly hp: readonly [number, number];
  readonly caption: string;
  /** The other fighters in a crowd, for the line of HP under the stage. */
  readonly crowd: readonly { seat: number; name: string; hp: number; maxHp: number; out: boolean }[];
  /** The result once filed: the card's facts, what was paid, and the finished save (Watch it back). */
  readonly finished: FinishedAway | null;
  /** The bout ended while the player was away (a hidden tab, a closed app), not before their eyes in the pop-up. */
  readonly endedAway: boolean;
  /** The latest key moment for the polite live region; `id` changes with each one. */
  readonly announcement: { readonly id: number; readonly text: string };
  /** A step could not be played (an engine fault): Auto waits for the player to take over on the mat. */
  readonly stalled: boolean;
  /** How many mats are on screen: the pop-up stands aside while the bout (or another match) is on a mat. */
  readonly matsShown: number;
};

export type Clock = { schedule(run: () => void, ms: number): unknown; cancel(handle: unknown): void; now(): number };

type LiveBoutDeps = {
  clock: Clock;
  /** Where the duel save lives (the mat's `ddb-engine-duel`) and the result waits (`auto-finished-v1`). */
  storage: Store | null;
  /** Visit-only memory: whether the player last had the pop-up open or small. */
  visit: Store | null;
  file: (session: EngineSession) => FiledMatch | null;
  /** Whether the page is hidden now (a hidden tab's grace timer checks before finishing). */
  hidden: () => boolean;
  /** Tell the shell a bout moved in, so it loads the pop-up. */
  announceLive: () => void;
  readSpeed: () => AutoSpeed;
  writeSpeed: (speed: AutoSpeed) => void;
  /** The mode's adapter; the shell pop-up's (filed by `file`) when left out. */
  mode?: BoutMode;
};

const VIEW_KEY = saveKey("live-bout-view");
const NO_HP: readonly [number, number] = [0, 0];

export const LIVE_WORDS = {
  takeOver: "Take over",
  takeOverNote: "Back to the mat with the seat yours, right here.",
  watch: "Watch on the mat",
  skip: "Skip to result",
  minimise: "Make the bout small",
  done: "Done",
  stalled: "Auto stopped here. Take over on the mat to carry on.",
  oneAtATimeEyebrow: "One bout at a time",
  oneAtATimeTitle: "Your fighter is still in a bout.",
  finishNow: "Finish it now",
  finishNowNote: "Auto plays the rest at once and files it, then your new match starts.",
  takeItOver: "Take it over",
  takeItOverNote: "Back to that bout on the mat.",
  back: "Back",
} as const;

const movedInWords = (style: AutoStyle | null) =>
  `Auto is playing your bout in the pop-up${style ? `, ${style.name} style` : ""}. Press Escape to make it small.`;

/** The step's own line from the fight log, every fighter named (no "you"): "Gus buys Iron Palm at the Market." */
function stepCaption(session: EngineSession, from: number): string | null {
  const newest = fightLogEntries(session.game, -1, 8).find((entry) => entry.at >= from);
  return newest?.line ?? null;
}

const sameMatch = (left: SavedSession, right: SavedSession) =>
  left.setup.seed === right.setup.seed && left.decisions.length === right.decisions.length && JSON.stringify(left.setup.fighters) === JSON.stringify(right.setup.fighters);

export class AutoBoutHost {
  private readonly deps: LiveBoutDeps;
  /** The mode this host plays for (app/mat/auto-bout-host.ts). */
  readonly mode: BoutMode;
  private session: EngineSession | null = null;
  private seat = 0;
  private pair: StagePair = [0, 1];
  private told: MomentsTold = NOTHING_TOLD;
  private timers: unknown[] = [];
  private awayTimer: unknown = null;
  private readonly away = new AwayClock();
  /** The page is hidden with the bout playing: every save says so until it is shown again. */
  private hiddenNow = false;
  private spoken = 0;
  private released: { session: EngineSession; mode: ReleaseMode } | null = null;
  private lastSaved: string | null = null;
  private readonly listeners = new Set<() => void>();
  private state: LiveSnapshot;

  constructor(deps: LiveBoutDeps) {
    this.deps = deps;
    this.mode = deps.mode ?? popUpMode(deps.file);
    this.state = this.blank();
  }

  // ---------- Reading ----------

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.state;
  /** The session the pop-up is playing (for tests and the One bout at a time check), or null. */
  get live(): EngineSession | null { return this.state.status === "playing" ? this.session : null; }
  get playing() { return this.state.status === "playing"; }
  get replacementSave(): string | null {
    const saved = readDuelSave(this.deps.storage);
    return saved !== this.lastSaved ? saved : null;
  }

  // ---------- Into the pop-up ----------

  /**
   * Take over pacing a match the mat stopped pacing: the same object, mid-bout. Refused (false) when a bout is already
   * playing here, when the match is over, or when a person would have to act (an owned seat is not on Auto).
   */
  adopt(session: EngineSession, origin: LiveOrigin, rawSave = readDuelSave(this.deps.storage)): boolean {
    if (this.playing || session.over || !session.allOnAuto()) return false;
    this.cancelTimers();
    this.session = session;
    this.lastSaved = rawSave;
    this.seat = session.setup.humanSeats[0] ?? 0;
    this.pair = stagePair(session.game, this.seat);
    this.told = { ...NOTHING_TOLD, round: session.game.round };
    const style = autoStyleOf(session, this.seat);
    this.update({
      ...this.blank(), status: "playing", origin, view: this.rememberedView(), speed: this.deps.readSpeed(), style,
      label: matchLabelOf(session.setup.event?.kind, session.setup.mode), matsShown: this.state.matsShown,
      ...this.stage(), caption: `${chipLine(session.game.round)}. ${style ? `${style.name} style.` : ""}`.trim(),
      announcement: this.nextAnnouncement(movedInWords(style)),
    });
    this.writeSave();
    this.deps.announceLive();
    this.scheduleStep(this.wait(0));
    return true;
  }

  /**
   * A save the pop-up was playing when the page reloaded or closed (marked `reel`): pick it up on Auto where it was, even
   * one left unattended by a hidden page (owner, Dec 17). Its next save is attended again, so no turn counts as skipped.
   */
  resumeSaved(saved: SavedSession, rawSave: string | null = null): boolean {
    if (this.playing || !saved?.reel) return false;
    const session = EngineSession.restore(saved);
    return Boolean(session && readDuelSave(this.deps.storage) === rawSave && this.adopt(session, "boot", rawSave));
  }

  // ---------- Back to the mat ----------

  /**
   * Hand the bout back to the mat: stop pacing, give the seat to the player (Take over) or leave Auto on it (Watch on
   * the mat), save it as an ordinary duel, and keep the very object for the mat to claim. Null when nothing plays here.
   */
  release(mode: ReleaseMode, confirmedSave: string | null = null): EngineSession | null {
    const session = this.live;
    if (!session || (mode === "take-over" && !this.mode.allowTakeOver)) return null;
    const saved = readDuelSave(this.deps.storage);
    if (saved !== null && saved !== this.lastSaved && saved !== confirmedSave) return null;
    this.lastSaved = saved;
    this.cancelTimers();
    this.cancelAway();
    if (mode === "take-over") takeSeatBack(session, this.seat);
    this.hiddenNow = false;
    this.writeSave({ reel: false });
    this.released = { session, mode };
    this.session = null;
    this.update({ ...this.blank(), matsShown: this.state.matsShown });
    return session;
  }

  /** The session released for the mat, if it is the match `saved` holds (the mat checks before using it). */
  peekReleased(saved: SavedSession | null): { session: EngineSession; mode: ReleaseMode } | null {
    if (!this.released || !saved) return null;
    return sameMatch(this.released.session.save(), saved) ? this.released : null;
  }

  /** The mat has taken it (or opened something else): forget it. */
  clearReleased() { this.released = null; }

  // ---------- The player's controls ----------

  /** Skip to result: play the rest at once and file it. */
  skip() {
    const session = this.live;
    if (!session) return;
    this.cancelTimers();
    playsToEnd(session);
    if (session.over) this.finish();
    else this.stall();
  }

  setSpeed(speed: AutoSpeed) {
    if (speed === this.state.speed) return;
    this.deps.writeSpeed(speed);
    this.update({ speed, announcement: this.nextAnnouncement(speedWords(speed)) });
  }

  minimise() { this.setView("small"); }
  expand() { this.setView("open"); }

  /** Done: put the result away (it stays filed). */
  dismiss() {
    if (this.state.status !== "finished") return;
    clearFinishedAway(this.deps.storage);
    this.session = null;
    this.update({ ...this.blank(), matsShown: this.state.matsShown });
  }

  /** A bout finished away from the pop-up (a hidden tab, a reload): show its result here. */
  showFinished(finished: FinishedAway) {
    if (this.playing) return;
    const session = EngineSession.restore(finished.saved);
    this.session = session;
    if (session) {
      this.seat = session.setup.humanSeats[0] ?? 0;
      this.pair = stagePair(session.game, this.seat);
    }
    const stage = session ? this.stage() : {};
    this.update({
      ...this.blank(), status: "finished", view: this.rememberedView(), matsShown: this.state.matsShown, finished, endedAway: true,
      label: session ? matchLabelOf(session.setup.event?.kind, session.setup.mode) : this.state.label,
      ...stage, beat: session ? finishBeat(session.game, this.pair) : null,
    });
  }

  /** A mat came on screen (true) or went (false): the pop-up stands aside while one is up. */
  matShown(on: boolean) {
    this.update({ matsShown: Math.max(0, this.state.matsShown + (on ? 1 : -1)) });
  }

  // ---------- Away (decision 249, unchanged): hidden 3 s or more, the bout is finished at once ----------

  pageHidden(now: number) {
    if (!this.playing) return;
    this.away.hidden(now);
    this.hiddenNow = true;
    this.writeSave();
    this.cancelAway();
    this.awayTimer = this.deps.clock.schedule(() => { if (this.deps.hidden()) this.finishAway(); }, AWAY_GRACE_MS);
  }

  pageShown(now: number) {
    if (!this.playing) return;
    this.cancelAway();
    this.hiddenNow = false;
    if (this.away.shown(now) === "finish") this.finishAway();
    else this.writeSave();
  }

  // ---------- Pacing (§3.3) ----------

  /** The wait before the next step: the mat's floor for whoever acts next, or the beats on show plus the gap. */
  private wait(beatsMs: number) {
    const session = this.session!;
    return autoWait({ speed: this.state.speed, beatLeft: beatsMs, gap: BEAT_GAP_MS, autoToAct: session.waitingOn() === this.seat });
  }

  private scheduleStep(ms: number) {
    this.timers.push(this.deps.clock.schedule(() => this.step(), ms));
  }

  /** One paced step of the real session, then its beats on the stage one after another, then the next step. */
  private step() {
    const session = this.live;
    if (!session) return;
    this.timers = []; // every earlier timer (the last step's beats and this step) has fired
    if (session.over) { this.finish(); return; }
    if (personToAct(session, this.seat)) { this.stall(); return; }
    const from = session.game.events.length;
    const decisions = session.decisions.length;
    const hpBefore = session.game.players.map((player) => Math.max(0, player.hp));
    const arenaBefore = session.game.players.map((player) => player.arena);
    try { stepPaced(session); } catch (error) { softFailure("live-bout-step", error); this.stall(); return; }
    if (!session.over && session.decisions.length === decisions && session.game.events.length === from) { this.stall(); return; }
    this.pair = stagePair(session.game, this.seat);
    const [left, right] = this.pair;
    const before: [number, number] = [hpBefore[left] ?? 0, hpBefore[right] ?? 0];
    const beats = liveBeats({
      events: session.game.events, from, pair: this.pair, before, after: stageHp(session.game, this.pair),
      startArena: [arenaBefore[left], arenaBefore[right]], endArena: [session.game.players[left].arena, session.game.players[right].arena],
    });
    this.writeSave();
    const beatMs = (beat: ReelBeat) => BEAT_MS[beat.kind] / this.state.speed;
    let offset = 0;
    beats.forEach((beat, index) => {
      const at = offset;
      this.timers.push(this.deps.clock.schedule(() => this.showBeat(beat, index === 0 ? before : beats[index - 1].hp), at));
      offset += beatMs(beat);
    });
    if (!beats.length) this.showStep(stepCaption(session, from));
    this.tellMoments(beats);
    if (session.over) { this.timers.push(this.deps.clock.schedule(() => this.finish(), offset)); return; }
    this.scheduleStep(this.wait(offset));
  }

  private showBeat(beat: ReelBeat, hpBefore: readonly [number, number]) {
    if (!this.session) return;
    this.update({ beat, beatKey: this.state.beatKey + 1, hpBefore, hp: beat.hp, round: beat.round, fighters: this.fighters(), crowd: this.crowd() });
  }

  /** A step with no strike on the stage: the fighters at rest, its own line as the caption. */
  private showStep(caption: string | null) {
    const stage = this.stage();
    this.update({ ...stage, beat: null, hpBefore: stage.hp, caption: caption ?? this.state.caption });
  }

  private tellMoments(beats: readonly ReelBeat[]) {
    const session = this.session!;
    const { said, told } = keyMoments(this.told, { round: session.game.round, beats, fighters: this.fighters(), hp: stageHp(session.game, this.pair) });
    this.told = told;
    if (said.length) this.update({ announcement: this.nextAnnouncement(said.join(" ")) });
  }

  // ---------- The end (§3.7): filed once, the result kept until Done ----------

  private finish({ away = false } = {}) {
    const session = this.session;
    if (!session || this.state.status !== "playing" || !session.over) return;
    this.cancelTimers();
    this.cancelAway();
    const finished = finishedAwayOf(session, this.mode.file(session, summaryOf(session)));
    updateDuelSave(this.lastSaved, null, this.deps.storage);
    keepFinishedAway(finished, this.deps.storage);
    const facts = finished.facts;
    this.update({
      ...this.stage(), status: "finished", finished, endedAway: away, beat: finishBeat(session.game, this.pair), beatKey: this.state.beatKey + 1,
      announcement: this.nextAnnouncement(facts ? resultMoment(facts) : "The bout is over."),
    });
  }

  private finishAway() {
    const session = this.live;
    if (!session) return;
    this.cancelTimers();
    if (skipToResult(session)) this.finish({ away: true });
    else this.stall();
  }

  /** Auto cannot go on (an engine fault, or a person must act): the bout waits for the player on the mat. */
  private stall() {
    this.cancelTimers();
    this.update({ stalled: true, caption: LIVE_WORDS.stalled });
  }

  // ---------- Small parts ----------

  private fighters(): readonly [StageFighter, StageFighter] {
    const game = this.session!.game;
    return [stageFighter(game, this.pair[0]), stageFighter(game, this.pair[1])];
  }

  private crowd() { return bystanders(this.session!.game, this.pair); }

  private stage() {
    const game = this.session!.game;
    const hp = stageHp(game, this.pair);
    return { fighters: this.fighters(), hp, hpBefore: hp, round: game.round, crowd: this.crowd() };
  }

  /** The duel save, kept as the mat keeps it, with the pop-up's mark (and the away mark while hidden). */
  private writeSave({ reel = true, unattended = this.hiddenNow }: { reel?: boolean; unattended?: boolean } = {}) {
    const session = this.session;
    if (!session || session.over) return;
    const saved: SavedSession = { ...session.save(), ...(reel ? { reel: true as const } : {}) };
    const next = JSON.stringify(unattended ? markUnattended(saved) : saved);
    if (updateDuelSave(this.lastSaved, next, this.deps.storage, resumableSave)) this.lastSaved = next;
  }

  private setView(view: LiveView) {
    if (this.state.view === view) return;
    try { this.deps.visit?.setItem(VIEW_KEY, view); } catch { /* storage blocked: the choice lasts this page */ }
    this.update({ view });
  }

  private rememberedView(): LiveView {
    try { return this.deps.visit?.getItem(VIEW_KEY) === "small" ? "small" : "open"; } catch { return "open"; }
  }

  private nextAnnouncement(text: string) {
    this.spoken += 1;
    return { id: this.spoken, text };
  }

  private cancelTimers() {
    for (const timer of this.timers) this.deps.clock.cancel(timer);
    this.timers = [];
  }

  private cancelAway() {
    if (this.awayTimer !== null) this.deps.clock.cancel(this.awayTimer);
    this.awayTimer = null;
  }

  private blank(): LiveSnapshot {
    return {
      status: "idle", view: "open", origin: null, speed: this.deps.readSpeed(), style: null, label: "", round: 0, fighters: null,
      beat: null, beatKey: 0, hpBefore: NO_HP, hp: NO_HP, caption: "", crowd: [], finished: null, endedAway: false,
      announcement: { id: this.spoken, text: "" }, stalled: false, matsShown: 0,
    };
  }

  private update(change: Partial<LiveSnapshot>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}

// ---------- The browser's one live bout ----------

const browserClock: Clock = {
  schedule: (run, ms) => window.setTimeout(run, Math.max(0, ms)),
  cancel: (handle) => window.clearTimeout(handle as number),
  now: () => performance.now(),
};

/** The pop-up's host by its older name (the shell, the mat and their tests use it). */
export const LiveBout = AutoBoutHost;
export type LiveBout = AutoBoutHost;

let browserBout: LiveBout | null = null;

/** The app's live bout, made on first use with the browser's clock and stores. */
export function liveBout(): LiveBout {
  return browserBout ??= new LiveBout({
    clock: browserClock,
    storage: saveStorage,
    visit: visitStorage,
    file: (session) => fileFinishedMatch(session, browserDeps()),
    hidden: () => typeof document !== "undefined" && document.visibilityState === "hidden",
    announceLive: () => { try { window.dispatchEvent(new Event(LIVE_BOUT_EVENT)); } catch { /* no window */ } },
    readSpeed: () => readAutoSpeed(),
    writeSpeed: (speed) => writeAutoSpeed(speed),
  });
}
