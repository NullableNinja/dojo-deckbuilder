// The last exchange's receipt, kept only for the turn it happened in (design study W1-04). Once that turn ends (its Hide
// is filed), the mat stops showing it ("Impact certified" sat over the opponent's whole turn); the fight log keeps every
// exchange. Read from the game's own event list, so a reload, a Reversal or a Free-for-All seat all agree. Presentation
// only: which receipt to draw, never what happened.
import type { EngineGame } from "./engine-session.ts";
import type { Exchange } from "./mat-view.ts";

/** Whether a turn has ended (a Hide was filed) since the event at `index`. */
export function turnEndedSince(events: readonly { type: string }[], index: number): boolean {
  for (let at = index + 1; at < events.length; at += 1) if (events[at].type === "hide") return true;
  return false;
}

/** The exchange while its turn is still being played; null once that turn has ended. Its key is its event's index. */
export function turnExchange(exchange: Exchange | null, game: Pick<EngineGame, "events">): Exchange | null {
  return exchange && !turnEndedSince(game.events, Number(exchange.key)) ? exchange : null;
}
