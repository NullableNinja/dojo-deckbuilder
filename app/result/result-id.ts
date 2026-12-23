// A finished match's result id (app/result/match-filing.ts files each result once under it; Personnel, the verdicts and
// banter find it by it). Framework-free and tiny, so the Ladder's chain (app/mat/auto-continue.ts) and Node tests can
// name a result without the filing module and what it pulls in.
import type { SessionSetup } from "../mat/engine-session.ts";
import { matchIdFor } from "../career/match-id.ts";
import { fingerprint } from "../platform/save-store.ts";
import { isPractice } from "./match-events.ts";

/** What a result id is read from: the match's setup and the decisions it took (both restored from a save). */
type IdentifiedSession = { setup: Pick<SessionSetup, "mode" | "seed" | "fighters" | "event">; decisions: readonly unknown[] };

/** A practice redo never shares an id with the match it was cut from (the Daily's own practice is named apart). */
const practicePrefix = (session: IdentifiedSession) => (isPractice(session.setup) ? session.setup.event?.kind === "daily" ? "daily-practice:" : "redo:" : "");

/**
 * A stable id for this result of this match: a rematch with the same seed is a different result, and a practice redo
 * never shares an id with the match it was cut from. Two runs of one match are told apart by what they file as (a Story
 * bout and a contract can share a seed and fighters) and by the decisions they took, not only how many: a bout handed
 * to Auto can take as many decisions as one fought by hand. Setup and decisions are what a saved session restores, so a
 * reload keeps the id; who made each decision is left out, as a restore does not always bring that back.
 */
export const resultIdOf = (session: IdentifiedSession) => {
  const event = session.setup.event?.kind ? `:${session.setup.event.kind}:${session.setup.event.id ?? ""}` : "";
  return `${practicePrefix(session)}${matchIdFor(session.setup)}${event}:${session.decisions.length}:${fingerprint(JSON.stringify(session.decisions))}`;
};

/**
 * The id this result was filed under before ids told runs apart (match and decision count). A save filed before that
 * change still holds it, and a result found under it must not file again: its Rivalry K.O.s and contract outcome would
 * count twice. Remove once the 30-entry ledger has turned over (early 2027).
 */
export const legacyResultIdOf = (session: IdentifiedSession) => {
  return `${practicePrefix(session)}${matchIdFor(session.setup)}:${session.decisions.length}`;
};
