// Which reveal the mat flashes, and what its label says: the engine's newest `cards-revealed` event since the mat last
// looked (a card's printed "reveal"). Framework-free, so Node tests read it; it reads the event log and decides nothing.
import type { EngineEvent } from "./engine-session.ts";

/** A reveal the mat shows: whose it is, the cards (catalog IDs), the card that revealed them, and its place in the log. */
export type Reveal = { at: number; player: number; cards: string[]; source: string | null };

const asReveal = (event: EngineEvent, at: number): Reveal | null => {
  if (event.type !== "cards-revealed" || typeof event.player !== "number" || !Array.isArray(event.cards) || !event.cards.length) return null;
  return { at, player: event.player, cards: event.cards.filter((card): card is string => typeof card === "string"), source: typeof event.source === "string" ? event.source : null };
};

/** The newest reveal at or after `from` in the log, or null. */
export function revealSince(events: readonly EngineEvent[], from: number): Reveal | null {
  for (let at = events.length - 1; at >= Math.max(0, from); at -= 1) {
    const reveal = asReveal(events[at], at);
    if (reveal) return reveal;
  }
  return null;
}

/** Where the mat starts looking when it opens: a match resumed just after a reveal (the log's last event) shows it;
 *  any earlier reveal is history, in the Fight Log. */
export const firstLook = (events: readonly EngineEvent[]) => (asReveal(events.at(-1) ?? { type: "" }, events.length - 1) ? events.length - 1 : events.length);

/** More cards than this (a revealed hand) show the first few and a count. */
export const MOST_FACES = 3;

/** "Revealed by Permit Office Rooftop Garden: Footwork Drill, Cover Up +1": the asker, then the cards shown and how many more. */
export function revealLabel(source: string, names: string[]): string {
  const more = names.length - MOST_FACES;
  return `Revealed by ${source}: ${names.slice(0, MOST_FACES).join(", ")}${more > 0 ? ` +${more}` : ""}`;
}
