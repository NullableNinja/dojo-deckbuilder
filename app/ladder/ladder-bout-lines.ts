// The story of an auto-battled Field Test bout, told from the engine's own event log: the bell, the biggest hits and
// Belt promotions in the order they happened, the knockout, and a line from each fighter (content/fighter-voices.json).
// Pure and deterministic: the same bout always reads the same. Presentation only; no rules live here.
import { voiceLine } from "../mat/fighter-voices.ts";

export type StoryEvent = { type: string; round?: number; attacker?: number; defender?: number; damage?: number; card?: string; player?: number; belt?: string; reversal?: unknown };
type StoryBeat = { round: number | null; kind: "bell" | "hit" | "promotion" | "reversal" | "knockout"; text: string };
export type BoutStory = { beats: StoryBeat[]; quotes: { speakerId: string; text: string; won: boolean }[] };

const MOST_HITS = 3;

/** How a bout ended, in words, by the engine's win reason (a two-fighter bout logs no knockout event of its own). */
const FINISH: Record<string, (winner: string, loser: string) => string> = {
  "knockout": (_, loser) => `${loser} hits the carpet.`,
  "last-fighter-standing": (_, loser) => `${loser} hits the carpet.`,
  "simultaneous-knockout": (winner) => `Both fighters go down together; ${winner} takes it on the tiebreak.`,
  "black-belt": (winner) => `${winner} certifies Black Belt and wins on paper.`,
  "round-limit": (winner) => `The final bell rings; ${winner} wins on the scorecards.`,
};

export function boutStory({ events, ids, names, cardName, place, winner, reason = "", seed }: { events: StoryEvent[]; ids: [string, string]; names: [string, string]; cardName: (catalogId: string) => string; place: string; winner: number | null; reason?: string; seed: number }): BoutStory {
  const hits = events.filter((event) => event.type === "attack" && Number(event.damage) > 0);
  const biggest = new Set([...hits].sort((a, b) => Number(b.damage) - Number(a.damage)).slice(0, MOST_HITS));
  const beats: StoryBeat[] = [{ round: null, kind: "bell", text: `The bell rings in ${place}. ${names[0]} squares up to ${names[1]}.` }];
  for (const event of events) {
    if (biggest.has(event)) {
      const who = names[Number(event.attacker)];
      beats.push(event.reversal
        ? { round: event.round ?? null, kind: "reversal", text: `${who} turns it around with ${cardName(String(event.card))} for ${event.damage}.` }
        : { round: event.round ?? null, kind: "hit", text: `${who} lands ${cardName(String(event.card))} for ${event.damage}.` });
    } else if (event.type === "promotion" && event.belt) {
      beats.push({ round: event.round ?? null, kind: "promotion", text: `${names[Number(event.player)]} is promoted to ${event.belt} Belt.` });
    } else if (event.type === "knockout") {
      beats.push({ round: event.round ?? null, kind: "knockout", text: `${names[Number(event.player)]} hits the carpet.` });
    }
  }
  if (winner === null) return { beats, quotes: [] };
  const loser = 1 - winner;
  if (!beats.some((beat) => beat.kind === "knockout")) {
    const lastRound = [...events].reverse().find((event) => event.round !== undefined)?.round ?? null;
    beats.push({ round: lastRound, kind: "knockout", text: (FINISH[reason] ?? FINISH.knockout)(names[winner], names[loser]) });
  }
  const quotes = [
    { speakerId: ids[winner], text: voiceLine(ids[winner], "win", seed), won: true },
    { speakerId: ids[loser], text: voiceLine(ids[loser], "lose", seed >>> 2), won: false },
  ].filter((quote): quote is { speakerId: string; text: string; won: boolean } => Boolean(quote.text));
  return { beats, quotes };
}
