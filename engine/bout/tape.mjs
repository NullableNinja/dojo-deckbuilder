/**
 * The recorder (docs/auto-play.md §3): one record per decision, so every reader of a played bout (the bout reel, the
 * live pop-up, Instant Replay, Incident Report, Sensei's Review, the K.O. poster, Redo) reads the same tape instead of
 * walking the bout again. Framework-free and deterministic: it only reads the session as each decision lands.
 *
 *   tape.start    { events, hp }                      before the first recorded decision
 *   tape.records  [{ seat, auto, eventsAfter, hp, status? }]   one per decision, in order
 */

const hpOf = (game) => game.players.map((player) => player.hp);

/**
 * Record a live session from now on. `status(game)`, when given, is kept beside each record (the reel's status strip).
 * Attach it before the first decision you want on the tape.
 */
export function recordTape(session, { status = null } = {}) {
  const { game } = session;
  const tape = { start: { events: game.events.length, hp: hpOf(game), decisions: session.decisions.length }, records: [] };
  session.listeners.push((mark) => {
    tape.records.push({ seat: mark.seat, auto: mark.auto, eventsAfter: game.events.length, hp: hpOf(game), ...(status ? { status: status(game) } : {}) });
  });
  return tape;
}

/**
 * Take over by beat (the cut is a lookup, not a search): how many decisions must stand for the game to hold event
 * number `eventIndex`. It is the decision after which the event first exists; 0 when it was already there at the start
 * of the tape. When no recorded decision reaches it, every decision on the tape stands.
 */
export function cutForEvent(tape, eventIndex) {
  if (tape.start.events > eventIndex) return tape.start.decisions;
  const index = tape.records.findIndex((record) => record.eventsAfter > eventIndex);
  return tape.start.decisions + (index < 0 ? tape.records.length : index + 1);
}

/** The tape as the bout reel's HP snapshots (app/mat/bout-reel.ts reelBeats): HP after each decision, by event count. */
export const hpSnapshots = (tape) => tape.records.map((record) => ({ events: record.eventsAfter, hp: record.hp }));
