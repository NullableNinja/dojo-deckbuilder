/**
 * BoutSession: one bout played decision by decision (docs/auto-play.md §2). Setup + decisions is the whole game; the
 * control log says who made each decision; the marks keep that beside every decision. Every runner that plays a bout
 * without its player (the mat's Auto, the pop-up, Story Ringside, the Ladder reel, the Quarterly Review, sparring) is
 * this session with different controllers.
 *
 * Framework-free and deterministic: the game is built by an injected `createGame(setup)`, and the watch speed is read
 * through an injected function, so no browser storage or clock reaches the engine. The app's normaliser
 * (app/mat/engine-session.ts) decides the setup (card pool, career, printing, table revision) before it gets here.
 *
 * Seat controllers (engine/seat-control.mjs): `setup.controllers` (one per seat, optional) gives each seat its
 * controller from decision 0; without it an owned seat (`setup.humanSeats`) starts with its person and every other seat
 * with the match's computer.
 */
import { PERSON, autoController, controllerAt, controllerPolicies, isAuto, isComputer, isPerson, sameController, turnSplit, validController, validEntry } from "../seat-control.mjs";
import { challengePolicy } from "../daily/challenge.mjs";

/** Events worth stopping on, so a watcher sees each one. */
const VISIBLE_BEATS = new Set(["attack", "knockout", "elimination", "promotion", "victory", "scene-change", "combo-completed", "purchase"]);
export const defaultPolicy = /* @__PURE__ */ Object.freeze({ chooseAction: (game, legal) => game.defaultAction(legal), chooseChoice: (game) => game.defaultChoice() });

/** The save format this session writes when its save needs it (setup controllers or a computer hand-back). */
export const SAVE_FORMAT = 2;
/** Every save format a session can read. Format 1 is read forever: replay codes and the Highlight Binder hold them. */
export const READABLE_FORMATS = /* @__PURE__ */ Object.freeze([1, 2]);

/** A setup's starting controllers, kept only where well formed (a save is data from storage). */
export function setupControllers(setup) {
  const list = Array.isArray(setup?.controllers) ? setup.controllers : null;
  return list && list.every((controller) => controller === null || validController(controller)) ? list : null;
}

/**
 * A save's `watched` record, kept only where it is usable: decision numbers inside the save, speeds `speedOk` accepts.
 * Anything else replays as watched at 1x.
 */
export function savedWatch(raw, decisions, speedOk = (speed) => speed > 1) {
  const index = (key) => { const value = Number(key); return Number.isInteger(value) && value >= 0 && value < decisions ? value : null; };
  const speeds = new Map();
  for (const [key, speed] of Object.entries(raw?.speeds ?? {})) { const at = index(key); if (at !== null && speedOk(speed) && speed > 1) speeds.set(at, speed); }
  const unwatched = new Set((Array.isArray(raw?.unwatched) ? raw.unwatched : []).map(index).filter((at) => at !== null));
  return { speeds, unwatched };
}

export class BoutSession {
  /**
   * `createGame(setup)`: the engine game for the setup, ready for its first decision. `computer`: the policy for
   * computer seats without a spec. `styles`: the Auto styles file. `plans(id)`: a coaching plan's spec.
   * `styleId(id)`: the style an Auto controller plays (an unknown style plays the default). `autoAllowed(setup)`:
   * whether the match lets an owned seat go on Auto. `watchSpeed()`: the speed Auto is being watched at. `watching()`:
   * whether anyone can see the bout now (a page on screen); an Auto decision made while nobody can is unwatched, however
   * briefly the page was hidden (lead review of PR #106, M2). Headless runs are always watching.
   */
  constructor(setup, { createGame, computer = defaultPolicy, styles, plans = null, styleId = (id) => id, autoAllowed = () => true, watchSpeed = () => 1, watching = () => true }) {
    this.setup = setup;
    this.decisions = [];
    /** Changes of hands, in order (engine/seat-control.mjs). Empty while every seat keeps its starting controller. */
    this.control = [];
    /** Who made each decision, one per decision. */
    this.marks = [];
    /** Set when the engine offered a decision none of whose options it would accept (an engine bug). */
    this.stuck = null;
    this.watchSpeed = watchSpeed;
    this.watching = watching;
    /** Called after every decision with (mark, index): the recorder (engine/bout/tape.mjs) listens here. */
    this.listeners = [];
    this.styleId = styleId;
    this.autoAllowed = autoAllowed;
    this.policyOf = controllerPolicies({ computer, styles, plans });
    /** Auto policies that play to the setup's goal (`setup.autoGoal`), one per Auto controller in that seat. */
    this.goalPolicies = new Map();
    this.starts = setupControllers(setup);
    this.unwatched = false;
    this.replaying = null;
    this.game = createGame(setup);
    this.game.advanceAutomaticEvents();
  }

  get over() { return this.game.winner !== null; }

  isHuman(seat) { return this.setup.humanSeats.includes(seat); }

  /** The controller a seat starts the bout with: the setup's, else its person (owned) or the computer. */
  startController(seat) { return this.starts?.[seat] ?? null; }

  // ---- Seat controllers ----

  /** Who is making `seat`'s decisions now. */
  controllerOf(seat) {
    return controllerAt(this.control, seat, this.decisions.length, this.isHuman(seat), this.startController(seat));
  }

  /** Whether `seat` may be handed to Auto: its person's seat, in a match that allows Auto, still being played. */
  canAuto(seat) {
    if (this.over || !this.isHuman(seat)) return false;
    const allowed = this.setup.auto ? this.setup.auto.allowed : true;
    return allowed && this.autoAllowed(this.setup);
  }

  /**
   * Hand `seat` to a controller: a person, or Auto in a style (an unknown style plays the default). Only the seat's
   * owner changes hands, never a computer seat. Nothing in the game changes, the RNG included: the next decision is
   * simply made by the new controller. Returns whether the seat is now played by it.
   */
  setController(seat, controller) {
    if (this.over || !this.isHuman(seat) || isComputer(controller)) return false;
    const next = isAuto(controller) ? autoController(this.styleId(controller.style)) : PERSON;
    if (isAuto(next) && !this.canAuto(seat)) return false;
    return this.log(seat, next);
  }

  /**
   * Hand any seat to any controller (a coaching call, a hand back to the computer judgement a seat started with). The
   * caller decides whether the change is allowed; this only logs it. Returns true.
   */
  steer(seat, controller) {
    if (!validController(controller)) throw new Error(`Not a controller: ${JSON.stringify(controller)}`);
    return this.log(seat, controller);
  }

  log(seat, next) {
    if (sameController(this.controllerOf(seat), next)) return true;
    const at = this.decisions.length;
    const last = this.control.at(-1);
    // Two changes with no decision between them: only the last one ever decided anything.
    if (last && last.at === at && last.seat === seat) this.control.pop();
    if (!sameController(this.controllerOf(seat), next)) this.control.push({ at, seat, controller: next });
    return true;
  }

  /** Every owned seat still in the match is on Auto (the match can finish without its person). */
  allOnAuto() {
    return this.setup.humanSeats.length > 0 && this.setup.humanSeats.every((seat) => this.game.players[seat]?.eliminated || isAuto(this.controllerOf(seat)));
  }

  /** How many of a seat's turns it played, and in how many Auto decided (engine/seat-control.mjs turnSplit). */
  turnSplit(seat = this.setup.humanSeats[0] ?? 0) { return turnSplit(this.marks, seat); }

  /** Whether decision number `index` was made by Auto. */
  decidedByAuto(index) { return Boolean(this.marks[index]?.auto); }

  /** The seat whose input the game is waiting on, or null when it can advance by itself. */
  waitingOn() {
    const { game } = this;
    if (game.winner !== null) return null;
    if (game.pendingChoice) return game.pendingChoice.playerId;
    if (game.phase === "Honor") return null;
    return game.activePlayer;
  }

  /** The game waits on a seat a person is playing now (not one handed to Auto). */
  personToAct() {
    const seat = this.waitingOn();
    return seat !== null && isPerson(this.controllerOf(seat)) && !this.game.players[seat].eliminated;
  }

  /** Kept for the mat: the same as personToAct. */
  humanToAct() { return this.personToAct(); }

  legalFor(seat) {
    const { game } = this;
    if (game.winner !== null || game.pendingChoice || game.activePlayer !== seat || game.phase === "Honor") return [];
    return game.getLegalActions(seat);
  }

  act(action) { return this.apply({ kind: "action", action }); }

  choose(optionId) { return this.apply({ kind: "choice", optionId }); }

  /**
   * Let every seat a person is not playing move until a person must act, the game ends, or something worth watching
   * happens. Each seat plays with its own controller's policy. With `pace: "decision"` it also stops after each Auto
   * decision. Returns the events produced.
   */
  /**
   * The policy a seat plays now. An Auto seat the setup names a goal for (`autoGoal`: a Daily Bout's challenge) plays to
   * that goal around its own style, as the challenge's proof does (engine/daily/challenge.mjs challengePolicy), so
   * handing the seat to Auto never quietly gives up the day's card. Every other seat plays its controller's policy.
   */
  seatPolicy(seat, controller) {
    const policy = this.policyOf(controller);
    const goal = this.setup.autoGoal;
    if (!goal || goal.seat !== seat || !isAuto(controller)) return policy;
    const key = JSON.stringify(controller);
    if (!this.goalPolicies.has(key)) this.goalPolicies.set(key, challengePolicy({ goal: goal.goal }, goal.card, policy));
    return this.goalPolicies.get(key);
  }

  stepBots(options = {}) {
    const { maxSteps = 40, pace = "beat" } = typeof options === "number" ? { maxSteps: options } : options;
    const { game } = this;
    const before = game.events.length;
    for (let step = 0; step < maxSteps && game.winner === null; step += 1) {
      game.advanceAutomaticEvents();
      const seat = this.waitingOn();
      if (seat === null) break;
      const controller = this.controllerOf(seat);
      if (isPerson(controller) && !game.players[seat].eliminated) break;
      if (!this.botMove(seat, this.seatPolicy(seat, controller))) break;
      if (pace === "decision" && isAuto(controller)) break;
      if (game.events.slice(before).some((event) => VISIBLE_BEATS.has(event.type))) break;
    }
    return game.events.slice(before);
  }

  /**
   * Play on at once until the match ends or a person must act (Skip to result, a match finished while its player is
   * away, every headless runner). Nobody watches these decisions. Returns whether the match is over.
   */
  runToEnd(limit = 3000) {
    this.unwatched = true;
    try {
      for (let guard = 0; guard < limit && !this.over && !this.personToAct(); guard += 1) {
        const decisions = this.decisions.length;
        const events = this.game.events.length;
        this.stepBots(200);
        if (this.stuck || (this.decisions.length === decisions && this.game.events.length === events)) break;
      }
    } finally { this.unwatched = false; }
    return this.over;
  }

  /**
   * The save: setup + decisions, plus the control log and how Auto's decisions were watched when there are any.
   * Format 2 only when the save needs it (setup controllers, or a hand-off a format-1 reader would refuse); every
   * other save is format 1, byte for byte as before.
   */
  save() {
    const speeds = {};
    const unwatched = [];
    this.marks.forEach((mark, index) => { if (mark.unwatched) unwatched.push(index); else if ((mark.speed ?? 1) > 1) speeds[index] = mark.speed; });
    const watched = { ...(Object.keys(speeds).length ? { speeds } : {}), ...(unwatched.length ? { unwatched } : {}) };
    const needsTwo = Boolean(this.starts) || this.control.some((entry) => isComputer(entry.controller) || entry.controller.plan || !this.isHuman(entry.seat));
    return { format: needsTwo ? SAVE_FORMAT : 1, setup: this.setup, decisions: [...this.decisions], ...(this.control.length ? { control: this.control.map((entry) => ({ ...entry })) } : {}), ...(Object.keys(watched).length ? { watched } : {}) };
  }

  /**
   * Replay a save's decisions into this fresh session under its control log, each Auto decision as it was seen then.
   * Returns false if a decision no longer applies. `speedOk`: the watch speeds the app offers.
   */
  replay(saved, speedOk) {
    this.control.push(...this.savedControl(saved));
    const watched = savedWatch(saved.watched, saved.decisions.length, speedOk);
    try {
      for (const [index, decision] of saved.decisions.entries()) {
        this.replaying = { speed: watched.speeds.get(index) ?? 1, unwatched: watched.unwatched.has(index) };
        if (!this.apply(decision)) return false;
      }
    } finally { this.replaying = null; }
    return true;
  }

  /** One decision by a seat's policy. If the policy picks something the engine refuses, try the other options. */
  botMove(seat, policy) {
    const { game } = this;
    const pending = game.pendingChoice;
    if (pending) {
      const preferred = policy.chooseChoice(game, pending).optionId;
      const ordered = [preferred, ...pending.options.map((option) => option.id).filter((id) => id !== preferred)];
      if (ordered.some((optionId) => this.apply({ kind: "choice", optionId }))) return true;
      this.stuck = { kind: pending.kind, playerId: pending.playerId, options: pending.options.map((option) => option.id) };
      return false;
    }
    const legal = game.getLegalActions(seat);
    const preferred = policy.chooseAction(game, legal);
    return [preferred, ...legal.filter((action) => action !== preferred)].some((action) => this.apply({ kind: "action", action }));
  }

  apply(decision) {
    const { game } = this;
    game.advanceAutomaticEvents();
    const mark = this.markFor(decision);
    const applied = decision.kind === "choice" ? game.resolveChoice({ optionId: decision.optionId }) : game.applyAction(decision.action);
    if (!applied) return false;
    this.decisions.push(decision);
    this.marks.push(mark);
    game.advanceAutomaticEvents();
    for (const listener of this.listeners) listener(mark, this.decisions.length - 1);
    return true;
  }

  /**
   * A save's control log, keeping only the hand-offs this session could have made (a save is data from storage): in
   * decision order, no later than the save's last decision. On a seat its person owns: to that person, or to Auto where
   * this match allows Auto, or back to the computer judgement the seat started with (a hand back). On any other seat:
   * a coaching call (Auto with a plan, or the computer on another judgement); never a person. Anything else would let a save seat a
   * person in the computer's chair, or pay a person's rate for the computer's play.
   */
  savedControl(saved) {
    const entries = Array.isArray(saved.control) ? saved.control.filter(validEntry) : [];
    const ordered = entries.every((entry, index) => index === 0 || entries[index - 1].at <= entry.at);
    const startsAsComputer = (entry) => { const start = this.startController(entry.seat); return isComputer(start) && sameController(start, entry.controller); };
    const fits = (entry) => {
      if (entry.at > saved.decisions.length) return false;
      if (startsAsComputer(entry)) return true;
      if (!this.isHuman(entry.seat)) return isComputer(entry.controller) || (isAuto(entry.controller) && Boolean(entry.controller.plan));
      return isPerson(entry.controller) || (isAuto(entry.controller) && (Boolean(entry.controller.plan) || this.canAuto(entry.seat)));
    };
    if (!ordered || !entries.every(fits)) return [];
    return entries.map(({ at, seat, controller }) => ({ at, seat, controller: isAuto(controller) ? autoController(this.styleId(controller.style), controller.plan) : isPerson(controller) ? PERSON : controller }));
  }

  /** Who is about to make `decision`, read before it is applied. */
  markFor(decision) {
    const { game } = this;
    const pending = game.pendingChoice;
    const seat = decision.kind === "choice" ? pending?.playerId ?? game.activePlayer : decision.action.playerId;
    // An Auto decision is one anyone but a person made on a seat a person owns (control.mjs controlSummary): an Auto
    // style, or the computer judgement a watched seat was handed back to or taken over from.
    const controller = this.controllerOf(seat);
    const auto = isAuto(controller) || (isComputer(controller) && this.isHuman(seat));
    const unwatched = auto && (this.replaying ? this.replaying.unwatched : this.unwatched || !this.watching());
    const speed = auto && !unwatched ? (this.replaying ? this.replaying.speed : this.watchSpeed()) : 1;
    return { seat, own: !pending && game.activePlayer === seat, turn: game.turns ?? 0, window: pending?.kind ?? null, auto, ...(unwatched ? { unwatched: true } : {}), ...(speed > 1 ? { speed } : {}) };
  }
}
