// The Memo of the Day (docs/cleanup/plan.md §2.3): one office memo for the whole building, the same for everyone on a
// local date. It was the Corporate Ladder's Building Notice; the Ladder keeps reading it as the day's twist, and Today
// shows it as the Memo of the Day. The memos are the Ladder event deck's notice deck (content/field-test.json
// buildingNotice.deck); the pick is a stable hash of the viewer's local day, never a random draw. Framework-free.
import config from "../../content/field-test.json" with { type: "json" };
import ladderEvents from "../../content/ladder-events.json" with { type: "json" };
import ladderEventDropIns from "#drop-ins/ladder-events";
import { mergeById } from "../content/drop-ins.mjs";
import { localDateKey, noticeFor } from "./twists.mjs";

/** Every memo on file: the notice deck of the Ladder's events, drop-ins included. */
export const MEMOS = mergeById(ladderEvents.events, ladderEventDropIns).filter((event) => event.deck === config.buildingNotice.deck);

/** The memo on file for a date (default: now), as the full event; null when no memo is on file. */
export const memoEventOn = (date = new Date(), memos = MEMOS) => noticeFor(localDateKey(date), memos) ?? null;

/** The Memo of the Day: its id, title and line, or empty strings when no memo is on file. */
export function memoOfTheDay(date = new Date(), memos = MEMOS) {
  const memo = memoEventOn(date, memos);
  return memo ? { id: memo.id, title: memo.title, line: memo.line ?? memo.text } : { id: "", title: "", line: "" };
}
