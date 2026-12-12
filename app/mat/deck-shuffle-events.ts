// Which deck shuffles the mat shows and what it says about them (docs/deck-shuffle.md). Pure and framework-free, so
// the riffle (app/mat/deck-shuffle.tsx) and the Node tests read the same rules.

export type LogEvent = { type: string; player?: unknown; reason?: unknown; cards?: unknown };
export type ShownShuffle = { at: number; seat: number; cards: number; reason: "refill" | "effect" };

/** The mid-match shuffles in `events` from position `from` on (for one seat, or any), oldest first. The opening deal never shows. */
export function freshShuffles(events: readonly LogEvent[], from: number, seat: number | null = null): ShownShuffle[] {
  const shown: ShownShuffle[] = [];
  for (let at = Math.max(0, from); at < events.length; at += 1) {
    const event = events[at];
    if (event.type !== "shuffle" || (event.reason !== "refill" && event.reason !== "effect") || typeof event.player !== "number") continue;
    if (seat !== null && event.player !== seat) continue;
    shown.push({ at, seat: event.player, cards: Number(event.cards) || 0, reason: event.reason });
  }
  return shown;
}

/** The newest of them, else null. */
export const latestShuffle = (events: readonly LogEvent[], from: number, seat: number | null = null): ShownShuffle | null => freshShuffles(events, from, seat).at(-1) ?? null;

/** What the live region says: "Your deck was shuffled: 18 cards." (several at once are read in order). */
export function shuffleAnnouncement(shown: ShownShuffle | readonly ShownShuffle[], human: number, name: (seat: number) => string): string {
  return [shown].flat().map((one) => `${one.seat === human ? "Your" : `${name(one.seat)}'s`} deck was shuffled: ${one.cards} card${one.cards === 1 ? "" : "s"}.`).join(" ");
}

