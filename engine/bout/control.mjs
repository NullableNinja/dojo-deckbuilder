/**
 * Take over, hand back and the one ledger shape (docs/auto-play.md §4). Bookkeeping only: none of these touches the
 * game or its RNG, so a bout taken over and played exactly as Auto would have played it is the same bout, event for
 * event. Framework-free and deterministic.
 */
import { COMPUTER, PERSON, controllerAt, isPerson, sameController, turnSplit } from "../seat-control.mjs";

/** A save's watch record, kept only for decisions before `cut`. */
function watchedBefore(watched, cut) {
  if (!watched) return undefined;
  const speeds = Object.fromEntries(Object.entries(watched.speeds ?? {}).filter(([index]) => Number(index) < cut));
  const unwatched = (watched.unwatched ?? []).filter((index) => index < cut);
  const kept = { ...(Object.keys(speeds).length ? { speeds } : {}), ...(unwatched.length ? { unwatched } : {}) };
  return Object.keys(kept).length ? kept : undefined;
}

/**
 * Take over: the save cut at decision `cut`, with `seat` owned by its person and played by them from the cut on. The
 * real earlier controllers stay in the log (and in `setup.controllers`), so the ledger names who actually played each
 * decision before the cut, and a hand back finds the controller that was interrupted:
 * - a switch made exactly at the cut (Auto switched on at decision 0, then taken over on the reel's opening) is kept,
 *   with the person's entry after it;
 * - a seat nobody owned keeps its starting controller explicitly (the computer), so owning it from the cut on never
 *   turns the computer's earlier decisions into the person's.
 */
export function cutAt(saved, cut, seat) {
  const at = Math.max(0, Math.min(cut, saved.decisions.length));
  const owned = saved.setup.humanSeats.includes(seat);
  const humanSeats = owned ? saved.setup.humanSeats : [...saved.setup.humanSeats, seat].sort((a, b) => a - b);
  const starts = saved.setup.controllers ?? null;
  const pinStart = !owned && !starts?.[seat];
  const controllers = pinStart ? Array.from({ length: Math.max(starts?.length ?? 0, seat + 1) }, (_, index) => (index === seat ? COMPUTER : starts?.[index] ?? null)) : starts;
  const control = [...(saved.control ?? []).filter((entry) => entry.at <= at), { at, seat, controller: PERSON }];
  const watched = watchedBefore(saved.watched, at);
  const format = controllers ? 2 : saved.format;
  return { format, setup: { ...saved.setup, humanSeats, ...(controllers ? { controllers } : {}) }, decisions: saved.decisions.slice(0, at), control, ...(watched ? { watched } : {}) };
}

/**
 * The controller `seat` had before its person took it over: the last controller that was not a person, or the seat's
 * starting controller. Null when a person has always played it.
 */
export function controllerBefore(session, seat) {
  let previous = session.startController?.(seat) ?? null;
  for (const entry of session.control) if (entry.seat === seat && !isPerson(entry.controller)) previous = entry.controller;
  return previous && !isPerson(previous) ? previous : null;
}

/**
 * Hand back: `seat` goes back to the controller it had before the take-over (an Auto style, a coaching plan, the
 * computer judgement it was watched with). Everything played by hand stays the person's in the log. Returns the
 * controller it went back to, or null when there is none to go back to.
 */
export function handBack(session, seat) {
  const previous = controllerBefore(session, seat);
  if (!previous) return null;
  if (!sameController(session.controllerOf(seat), previous)) session.steer(seat, previous);
  return previous;
}

/**
 * The one ledger shape: `{ turns, autoTurns, unwatchedTurns?, watchedSpeeds? }` for `seat`. A turn is an Auto turn
 * when anyone but a person decided in it (an Auto style or a computer judgement playing the owner's seat). `watch`
 * describes a precomputed tape watched in a reel: `{ speed, skippedShare }`, the fastest speed and the share of beats
 * skipped past; it replaces the per-decision watch marks, which a precomputed tape does not have.
 */
export function controlSummary(session, seat = 0, watch = null) {
  const owned = session.setup.humanSeats.includes(seat);
  const start = session.startController?.(seat) ?? null;
  const byHand = (index) => isPerson(controllerAt(session.control, seat, index, owned, start));
  const marks = session.marks.map((mark, index) => (mark.seat === seat ? { ...mark, auto: !byHand(index) } : mark));
  const split = turnSplit(marks, seat);
  if (!watch) return split;
  const { turns, autoTurns } = split;
  const unwatchedTurns = Math.min(autoTurns, Math.round(turns * Math.max(0, watch.skippedShare ?? 0)));
  const watched = autoTurns - unwatchedTurns;
  const rate = Math.floor(watch.speed ?? 1);
  return { turns, autoTurns, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(rate > 1 && watched ? { watchedSpeeds: { [rate]: watched } } : {}) };
}
