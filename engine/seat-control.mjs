/**
 * Seat controllers: who is making a seat's decisions right now (docs/auto-battle-plan.md §3.1).
 *
 * A seat's owner (the setup's `humanSeats`) never changes during a match; its controller can:
 *   { kind: "person" }                 a person decides (the mat's hand and windows)
 *   { kind: "auto", style: "<id>" }    an Auto style plays the seat for its person (content/auto-styles.json)
 *   { kind: "computer" }               the match's computer opponent (the setup's difficulty)
 *   { kind: "computer", spec }         the computer playing a named judgement (engine/bout/policy.mjs)
 *   { kind: "auto", style, plan }      an Auto style following a coaching call (the Quarterly Review)
 *
 * A seat's starting controller comes from the setup (`setup.controllers`, one per seat) or, without one, from whether
 * a person owns the seat.
 *
 * Switching controller is bookkeeping only: it appends to a control log and never touches the game or its RNG, so a
 * match is still setup + decisions, and the log only says who made each decision. Framework-free and deterministic.
 */
import { coachedPolicy } from "./bots/difficulty.mjs";
import { policyFor, validSpec } from "./bout/policy.mjs";

export const PERSON = /* @__PURE__ */ Object.freeze({ kind: "person" });
export const COMPUTER = /* @__PURE__ */ Object.freeze({ kind: "computer" });
/** The computer on a named judgement (engine/bout/policy.mjs), or the match's own computer without a spec. */
export const computerController = (spec) => (spec ? Object.freeze({ kind: "computer", spec }) : COMPUTER);
/** An Auto style, optionally following a coaching call (`plan`: an id the caller's `plans` resolves). */
export const autoController = (style, plan) => Object.freeze({ kind: "auto", style: String(style), ...(plan ? { plan: String(plan) } : {}) });

export const isPerson = (controller) => controller?.kind === "person";
export const isAuto = (controller) => controller?.kind === "auto";
export const isComputer = (controller) => controller?.kind === "computer";
const specOf = (controller) => (controller?.spec ? JSON.stringify(controller.spec) : null);
export const sameController = (left, right) => left?.kind === right?.kind && (left?.style ?? null) === (right?.style ?? null)
  && (left?.plan ?? null) === (right?.plan ?? null) && specOf(left) === specOf(right);

/** Whether a stored controller is well formed (a save is data from storage, so it is checked before use). */
export function validController(controller) {
  if (!controller || typeof controller !== "object") return false;
  if (controller.kind === "person") return true;
  if (controller.kind === "computer") return controller.spec === undefined || validSpec(controller.spec);
  return controller.kind === "auto" && typeof controller.style === "string" && controller.style.length > 0
    && (controller.plan === undefined || (typeof controller.plan === "string" && controller.plan.length > 0));
}

/** A well-formed control log entry: `at` is how many decisions had been taken when the seat changed hands. */
export const validEntry = (entry) => Boolean(entry) && Number.isInteger(entry.at) && entry.at >= 0 && Number.isInteger(entry.seat) && entry.seat >= 0 && validController(entry.controller);

/**
 * The controller of `seat` when decision number `at` is taken: the last log entry for the seat at or before it, else
 * the seat's starting controller (`start`: the setup's `controllers[seat]`; without one a person for an owned seat,
 * the computer otherwise).
 */
export function controllerAt(log, seat, at, owned, start = null) {
  let current = start ?? (owned ? PERSON : COMPUTER);
  for (const entry of log) if (entry.seat === seat && entry.at <= at) current = entry.controller;
  return current;
}

// ---- Auto styles (data) ------------------------------------------------------------------

/** Every reason a styles file cannot be used (empty when it can). Habits are checked by coachedPolicy's validator. */
export function validateAutoStyles(data) {
  const errors = [];
  if (!data || typeof data !== "object") return ["auto styles: not an object"];
  if (typeof data.base !== "string") errors.push("auto styles: base must name a difficulty");
  if (typeof data.peeksAtHand !== "boolean") errors.push("auto styles: peeksAtHand must be true or false");
  const styles = Array.isArray(data.styles) ? data.styles : [];
  if (!styles.length) errors.push("auto styles: no styles");
  const ids = new Set();
  for (const style of styles) {
    const label = `auto style ${style?.id ?? "?"}`;
    if (typeof style?.id !== "string" || !/^[a-z][a-z-]*$/.test(style.id)) errors.push(`${label}: id must be lowercase words`);
    if (ids.has(style?.id)) errors.push(`${label}: duplicate id`);
    ids.add(style?.id);
    if (typeof style?.name !== "string" || !style.name) errors.push(`${label}: missing name`);
    if (typeof style?.line !== "string" || !style.line) errors.push(`${label}: missing line`);
    if (style?.formerly !== undefined && !(Array.isArray(style.formerly) && style.formerly.every((name) => typeof name === "string" && name && name !== style.name))) errors.push(`${label}: formerly must list earlier names (search only)`);
    const gauges = style?.gauges ?? {};
    if (!["attack", "guard", "focus"].every((key) => Number.isInteger(gauges[key]) && gauges[key] >= 1 && gauges[key] <= 3)) errors.push(`${label}: gauges attack, guard and focus must be 1–3`);
    try { coachedPolicy(data.base, style?.habits ?? {}); } catch (error) { errors.push(`${label}: ${error.message}`); }
    if (style?.ladderHabits !== undefined || data.ladderHabits !== undefined) {
      // Habits laid over the style's own on the Corporate Ladder (styleLadderHabits).
      try { coachedPolicy(data.base, styleLadderHabits(data, style)); } catch (error) { errors.push(`${label} ladderHabits: ${error.message}`); }
    }
  }
  if (!ids.has(data.default)) errors.push(`auto styles: default "${data.default}" is not a style`);
  return errors;
}

export const autoStyle = (data, id) => data.styles.find((style) => style.id === id) ?? null;

/**
 * The habits a style plays by on the Corporate Ladder: its own, then the styles file's `ladderHabits` (every style's
 * there), then the style's own `ladderHabits`.
 */
export const styleLadderHabits = (data, style) => ({ ...style?.habits, ...data.ladderHabits, ...style?.ladderHabits });

/**
 * Policies for controllers, built once each so switching back and forth rebuilds nothing. `computer` is the match's
 * own computer policy; a computer controller with a spec plays that spec (engine/bout/policy.mjs). Auto styles play with
 * the styles file's base judgement and peeking rule; an Auto controller with a `plan` plays the spec `plans(plan)`.
 */
export function controllerPolicies({ computer, styles, plans = null }) {
  const autos = new Map();
  return (controller) => {
    if (isComputer(controller) && controller.spec) return policyFor(controller.spec);
    if (isAuto(controller) && controller.plan) {
      const spec = plans?.(controller.plan);
      if (!spec) throw new Error(`Unknown coaching plan ${controller.plan}`);
      return policyFor(spec);
    }
    if (!isAuto(controller)) return computer;
    if (!autos.has(controller.style)) {
      const style = autoStyle(styles, controller.style);
      if (!style) throw new Error(`Unknown Auto style ${controller.style}`);
      autos.set(controller.style, coachedPolicy(styles.base, style.habits, { peeksAtHand: styles.peeksAtHand }));
    }
    return autos.get(controller.style);
  };
}

// ---- Turn ledger (who played each turn) --------------------------------------------------

/**
 * Group one seat's decisions into its turns and say who decided in each (docs/auto-battle-plan.md §3.8). A seat's
 * turn is its own turn plus every window it answers before its next one; windows before its first turn join the first.
 * A choice the seat answers as its own turn opens, before its first action (an upkeep program), belongs to that turn:
 * the engine's turn counter (`turn`) has already moved on to it. `marks`: one `{ seat, own, turn, auto }` per decision,
 * in order. Returns `{ turns, autoTurns }`: turns with any decision, and those in which Auto made at least one; plus
 * `unwatchedTurns` when Auto finished any of them with nobody watching (a mark with `unwatched`: Skip to result, a
 * bout finished while its player was away). Their Merit is charged to the Timesheet (engine/economy/timesheet.mjs). Plus
 * `watchedSpeeds` when Auto turns were watched faster than 1x (a mark with `speed`): { [speed]: turns }, each turn at the
 * fastest speed any of its Auto decisions was watched at. They count less toward the level (packs.json earnRules.clearance).
 */
export function turnSplit(marks, seat) {
  const mine = marks.filter((mark) => mark.seat === seat);
  const ownTurns = new Set(mine.filter((mark) => mark.own).map((mark) => mark.turn));
  const groups = [];
  let openTurn = null;
  for (const mark of mine) {
    const turn = ownTurns.has(mark.turn) ? mark.turn : openTurn;
    if (turn !== openTurn) {
      // The first own turn absorbs any windows answered before it.
      if (openTurn !== null || !groups.length) groups.push({ auto: false, unwatched: false, speed: 1 });
      openTurn = turn;
    }
    if (!groups.length) groups.push({ auto: false, unwatched: false, speed: 1 });
    if (mark.auto) groups.at(-1).auto = true;
    if (mark.auto && mark.unwatched) groups.at(-1).unwatched = true;
    if (mark.auto && !mark.unwatched && Number(mark.speed) > 1) groups.at(-1).speed = Math.max(groups.at(-1).speed, Number(mark.speed));
  }
  const unwatchedTurns = groups.filter((group) => group.unwatched).length;
  const watchedSpeeds = {};
  for (const group of groups) if (group.auto && !group.unwatched && group.speed > 1) watchedSpeeds[group.speed] = (watchedSpeeds[group.speed] ?? 0) + 1;
  return { turns: groups.length, autoTurns: groups.filter((group) => group.auto).length, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(Object.keys(watchedSpeeds).length ? { watchedSpeeds } : {}) };
}

/** The share of a seat's turns its person played themself: 1 with no Auto turns (or no turns at all). */
export const selfShare = ({ turns, autoTurns }) => (turns > 0 ? (turns - autoTurns) / turns : 1);
